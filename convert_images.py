import os
from PIL import Image

# 建立目標資料夾
os.makedirs("static/assets", exist_ok=True)

# 來源檔案路徑
image_mappings = {
    "bg_cyberpunk.jpg": r"C:\Users\emmet\.gemini\antigravity\brain\3beb53eb-d955-4669-a960-e8f203d298cd\bg_cyberpunk_1779517545998.png",
    "bg_nordic.jpg": r"C:\Users\emmet\.gemini\antigravity\brain\3beb53eb-d955-4669-a960-e8f203d298cd\bg_nordic_1779517563393.png",
    "bg_aurora.jpg": r"C:\Users\emmet\.gemini\antigravity\brain\3beb53eb-d955-4669-a960-e8f203d298cd\bg_aurora_1779517580085.png",
    "bg_beach.jpg": r"C:\Users\emmet\.gemini\antigravity\brain\3beb53eb-d955-4669-a960-e8f203d298cd\bg_beach_1779517593250.png",
    "bg_gradient.jpg": r"C:\Users\emmet\.gemini\antigravity\brain\3beb53eb-d955-4669-a960-e8f203d298cd\bg_gradient_1779517606335.png"
}

print("開始轉換並搬移背景圖片...")
for dest_name, src_path in image_mappings.items():
    dest_path = os.path.join("static", "assets", dest_name)
    if os.path.exists(src_path):
        try:
            with Image.open(src_path) as img:
                # 轉為 RGB 格式後存成 JPEG
                rgb_img = img.convert("RGB")
                rgb_img.save(dest_path, "JPEG", quality=90)
                print(f"成功轉換: {src_path} -> {dest_path}")
        except Exception as e:
            print(f"轉換 {dest_name} 失敗: {e}")
    else:
        print(f"找不到來源檔案: {src_path}")

print("背景圖片處理完畢！")
