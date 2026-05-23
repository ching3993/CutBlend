# -*- coding: utf-8 -*-
import io
import os
import sys

# 強制設定標準輸出為 UTF-8 以防萬一
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

# 匯入專案的 FastAPI 應用程式
try:
    from main import app
except ImportError as e:
    print(f"[ERROR] 無法載入 main.py 中的 app。請確保在專案根目錄下執行此腳本。{e}")
    sys.exit(1)

# 初始化測試客戶端
client = TestClient(app)

# 建立測試輸出目錄
OUTPUT_DIR = "test_output"
os.makedirs(OUTPUT_DIR, exist_ok=True)

def create_test_foreground(filename="test_input.png"):
    """
    動態生成一個具有明顯前景與背景色彩的測試圖片。
    在白色背景上繪製一個金黃色的圓形，便於 rembg 進行去背。
    """
    size = (800, 800)
    # 創建白色背景的圖片
    img = Image.new("RGB", size, color="white")
    draw = ImageDraw.Draw(img)
    # 繪製金黃色的圓形 (前景)
    draw.ellipse([200, 200, 600, 600], fill="gold", outline="darkorange", width=10)
    
    # 轉為 bytes 以便模擬上傳
    img_byte_arr = io.BytesIO()
    img.save(img_byte_arr, format="PNG")
    img_byte_arr.seek(0)
    return img_byte_arr.getvalue()

def verify_removed_bg(png_bytes):
    """
    驗證去背後的圖片是否符合規格：
    1. 必須是 PNG 格式且色彩模式為 RGBA (具備透明通道)
    2. 原本是白色的角落像素 (例如 10, 10) 應該變為完全透明 (Alpha = 0)
    3. 原本是金黃色的中心像素 (例如 400, 400) 應該保持不透明 (Alpha = 255)
    """
    try:
        img = Image.open(io.BytesIO(png_bytes))
        
        # 1. 檢查模式
        if img.mode != "RGBA":
            return False, f"圖片色彩模式為 {img.mode}，並非 RGBA 透明模式"
            
        # 2. 檢查角落像素透明度 (應為透明)
        corner_pixels = [
            img.getpixel((10, 10)),
            img.getpixel((790, 10)),
            img.getpixel((10, 790)),
            img.getpixel((790, 790))
        ]
        for idx, pixel in enumerate(corner_pixels):
            # RGBA 中的第 4 個值為 Alpha (0 = 完全透明, 255 = 完全不透明)
            if pixel[3] > 50: # 容許些微羽化邊緣，但角落應接近完全透明
                return False, f"角落像素 {idx} 透明度檢測失敗: {pixel} (應為透明)"
                
        # 3. 檢查中心像素 (應為不透明的金黃色前景)
        center_pixel = img.getpixel((400, 400))
        if center_pixel[3] < 200: # 應為不透明
            return False, f"中心前景像素透明度檢測失敗: {center_pixel} (應為不透明)"
            
        return True, img
    except Exception as e:
        return False, f"解析去背圖片時發生錯誤: {str(e)}"

def run_single_pass(pass_number, bg_filename, foreground_scale=0.6, offset=(0, 0)):
    """
    執行單次去背與合成測試。
    - pass_number: 第幾次測試
    - bg_filename: 背景檔案名稱
    - foreground_scale: 前景縮放比例
    - offset: 前景偏移畫布中心的距離
    """
    print(f"\n--- [RUN] 開始執行第 {pass_number} 次去背與合成測試 ---")
    
    # 1. 動態生成測試前景圖片
    fg_bytes = create_test_foreground()
    
    # 2. 發送去背 API 請求
    print("正在呼叫後端去背 API (/api/remove-bg)...")
    files = {"file": ("test_input.png", fg_bytes, "image/png")}
    response = client.post("/api/remove-bg", files=files)
    
    if response.status_code != 200:
        print(f"[ERROR] 錯誤: API 回傳狀態碼 {response.status_code}")
        print(f"詳細資訊: {response.text}")
        return False
        
    print("[SUCCESS] API 成功回傳去背結果，開始驗證去背成效...")
    
    # 3. 驗證去背效果
    success, result = verify_removed_bg(response.content)
    if not success:
        print(f"[FAIL] 去背效果驗證失敗: {result}")
        return False
    
    foreground_img = result
    print("[SUCCESS] 去背效果驗證成功！(已成功去除白色背景，保留金黃色圓形前景)")
    
    # 4. 載入背景圖片進行合成
    bg_path = os.path.join("static", "assets", bg_filename)
    if not os.path.exists(bg_path):
        print(f"[ERROR] 錯誤: 找不到背景圖片 {bg_path}")
        return False
        
    print(f"正在載入背景圖片: {bg_filename}...")
    bg_img = Image.open(bg_path).convert("RGBA")
    
    # 5. 模擬前端 Canvas 合成邏輯
    # 計算前景圖片的大小 (等比例縮小至不超過背景尺寸的特定比例)
    bg_w, bg_h = bg_img.size
    max_dim = min(bg_w, bg_h) * foreground_scale
    
    fg_w, fg_h = foreground_img.size
    if fg_w > max_dim or fg_h > max_dim:
        if fg_w > fg_h:
            new_h = int((max_dim / fg_w) * fg_h)
            new_w = int(max_dim)
        else:
            new_w = int((max_dim / fg_h) * fg_w)
            new_h = int(max_dim)
    else:
        new_w, new_h = fg_w, fg_h
        
    resized_fg = foreground_img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    
    # 計算放置在背景中央的位置加上偏移量
    pos_x = int((bg_w - new_w) / 2 + offset[0])
    pos_y = int((bg_h - new_h) / 2 + offset[1])
    
    # 進行合成 (將前景透明貼圖貼到背景上)
    print("正在執行影像合成...")
    composite_img = Image.new("RGBA", bg_img.size)
    composite_img.paste(bg_img, (0, 0))
    composite_img.paste(resized_fg, (pos_x, pos_y), mask=resized_fg)
    
    # 儲存合成後的成品 (轉回 RGB 並儲存為 JPEG)
    output_filename = f"test_output_pass{pass_number}.jpg"
    output_path = os.path.join(OUTPUT_DIR, output_filename)
    final_img = composite_img.convert("RGB")
    final_img.save(output_path, "JPEG", quality=95)
    
    print(f"[SUCCESS] 合成成功！成品已儲存至: {output_path}")
    
    # 驗證合成檔案是否存在且大小大於 0
    if os.path.exists(output_path) and os.path.getsize(output_path) > 0:
        print(f"[PASS] 第 {pass_number} 次 Pass 成功！")
        return True
    else:
        print(f"[ERROR] 錯誤: 合成檔案 {output_path} 未正確產生或為空檔案")
        return False

def main():
    print("==================================================")
    print("[START] AI 智能去背與照片合成工坊 - 自動化功能測試開始")
    print("==================================================")
    
    # 定義三次測試的背景與參數
    test_cases = [
        {"bg_filename": "bg_cyberpunk.jpg", "scale": 0.6, "offset": (0, 0)},
        {"bg_filename": "bg_aurora.jpg", "scale": 0.5, "offset": (50, -50)},
        {"bg_filename": "bg_nordic.jpg", "scale": 0.7, "offset": (-80, 100)}
    ]
    
    passed_count = 0
    for idx, case in enumerate(test_cases, 1):
        success = run_single_pass(
            pass_number=idx,
            bg_filename=case["bg_filename"],
            foreground_scale=case["scale"],
            offset=case["offset"]
        )
        if success:
            passed_count += 1
        else:
            print(f"\n[FAIL] 測試在中途失敗！在第 {idx} 次測試未通過。")
            break
            
    print("\n==================================================")
    print(f"統計結果: 連續成功次數 {passed_count}/{len(test_cases)}")
    print("==================================================")
    
    if passed_count >= 3:
        print("[SUCCESS] 恭喜！去背與合成功能連續 3 次 Pass 成功！")
        sys.exit(0)
    else:
        print("[FAIL] 測試失敗，未達連續 3 次 Pass。")
        sys.exit(1)

if __name__ == "__main__":
    main()
