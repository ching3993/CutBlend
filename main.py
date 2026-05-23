import io
import logging
import asyncio
from fastapi import FastAPI, File, UploadFile, Response, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import rembg

# 設定日誌
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("photo-composer")

app = FastAPI(title="Photo Background Remover & Composer")

# 初始化全域 rembg 會話 (僅載入一次模型，避免多次載入造成記憶體問題或執行緒鎖死)
logger.info("正在初始化 AI 去背模型...")
rembg_session = rembg.new_session()
logger.info("AI 去背模型初始化完成！")

# 允許跨域請求（以防前端與後端分離部署時使用）
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.post("/api/remove-bg")
async def remove_background(file: UploadFile = File(...)):
    """
    接收上傳的圖片，使用 rembg AI 去除背景，並回傳透明背景的 PNG 格式圖片。
    """
    logger.info(f"收到去背請求，檔案名稱: {file.filename}")
    
    # 驗證檔案類型
    if not file.content_type.startswith("image/"):
        logger.error(f"檔案格式錯誤: {file.content_type}")
        raise HTTPException(status_code=400, detail="請上傳有效的圖片檔案")
        
    try:
        # 讀取上傳的圖片數據
        input_data = await file.read()
        
        # 使用 Pillow 開啟圖片
        input_image = Image.open(io.BytesIO(input_data))
        logger.info(f"輸入圖片原始大小: {input_image.size}, 格式: {input_image.format}")
        
        # 1. 統一將圖片轉為 RGB 或 RGBA 模式，洗乾淨任何干擾 AI 運算的其他通道或特殊格式 (如 CMYK)
        if input_image.mode not in ("RGB", "RGBA"):
            input_image = input_image.convert("RGB")
            logger.info("圖片色彩模式已轉換為 RGB")
            
        # 2. 等比例限制最大解析度為 1600 像素（優化 CPU 去背速度，防止記憶體溢出或網路超時）
        max_size = 1600
        w, h = input_image.size
        if w > max_size or h > max_size:
            if w > h:
                new_w = max_size
                new_h = int((max_size / w) * h)
            else:
                new_h = max_size
                new_w = int((max_size / h) * w)
            input_image = input_image.resize((new_w, new_h), Image.Resampling.LANCZOS)
            logger.info(f"圖片已等比例縮小至: {input_image.size}")
            
        # 將處理後乾淨的 PIL Image 轉存入 bytes
        img_byte_arr = io.BytesIO()
        input_image.save(img_byte_arr, format="PNG")
        prepared_data = img_byte_arr.getvalue()
        
        # 執行 rembg 去背 (使用 asyncio.to_thread 移至獨立執行緒，避免阻塞事件循環)
        logger.info("開始執行 AI 去背運算...")
        output_data = await asyncio.to_thread(
            rembg.remove, prepared_data, session=rembg_session
        )
        logger.info("AI 去背運算完成！")
        
        # 回傳透明背景的 PNG 圖片
        return Response(content=output_data, media_type="image/png")
        
    except Exception as e:
        logger.exception("去背過程中發生錯誤")
        raise HTTPException(status_code=500, detail=f"去背處理失敗: {str(e)}")

# 託管前端靜態網頁
# 我們將前端代碼放在專案的 static 資料夾中
# 這裡設定若訪問根目錄 "/"，則回傳 static/index.html
@app.get("/")
async def read_index():
    return FileResponse("static/index.html")

# 掛載 static 目錄，使其可以直接透過 /static/ 訪問裡面的資源
app.mount("/static", StaticFiles(directory="static"), name="static")

if __name__ == "__main__":
    import uvicorn
    logger.info("啟動 Photo Composer 伺服器...")
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
