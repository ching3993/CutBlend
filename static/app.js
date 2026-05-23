// ----------------------------------------------------
// 🎨 AI 智能去背與照片合成工坊 - 核心互動邏輯 (Canvas Engine)
// ----------------------------------------------------

document.addEventListener("DOMContentLoaded", () => {
    // 取得 DOM 元素
    const canvas = document.getElementById("photo-canvas");
    const ctx = canvas.getContext("2d");
    
    // 上傳與去背相關
    const dropZone = document.getElementById("drop-zone");
    const imageInput = document.getElementById("image-input");
    const statusContainer = document.getElementById("status-container");
    const statusText = document.getElementById("status-text");
    const layerContainer = document.getElementById("layer-container");
    const foregroundThumbnails = document.getElementById("foreground-thumbnails");
    
    // 背景相關
    const bgPresets = document.querySelectorAll(".bg-preset");
    const bgImageInput = document.getElementById("bg-image-input");
    const bgColorPickerTrigger = document.getElementById("bg-color-picker-trigger");
    const colorPickerContainer = document.getElementById("color-picker-container");
    const bgColorInput = document.getElementById("bg-color");
    
    // 編輯標籤頁切換
    const tabBtns = document.querySelectorAll(".tab-btn");
    const tabContents = document.querySelectorAll(".tab-content");
    
    // 調整滑桿與控制項
    const sliderOpacity = document.getElementById("slider-opacity");
    const sliderBrightness = document.getElementById("slider-brightness");
    const sliderContrast = document.getElementById("slider-contrast");
    const sliderSaturation = document.getElementById("slider-saturation");
    
    const valOpacity = document.getElementById("val-opacity");
    const valBrightness = document.getElementById("val-brightness");
    const valContrast = document.getElementById("val-contrast");
    const valSaturation = document.getElementById("val-saturation");
    
    // 陰影與羽化
    const sliderFeather = document.getElementById("slider-feather");
    const valFeather = document.getElementById("val-feather");
    const shadowEnable = document.getElementById("shadow-enable");
    const shadowSettingsPanel = document.getElementById("shadow-settings-panel");
    const sliderShadowBlur = document.getElementById("slider-shadow-blur");
    const valShadowBlur = document.getElementById("val-shadow-blur");
    const sliderShadowX = document.getElementById("slider-shadow-x");
    const valShadowX = document.getElementById("val-shadow-x");
    const sliderShadowY = document.getElementById("slider-shadow-y");
    const valShadowY = document.getElementById("val-shadow-y");
    const shadowColorInput = document.getElementById("shadow-color");
    
    // 文字相關
    const textInputContent = document.getElementById("text-input-content");
    const btnAddText = document.getElementById("btn-add-text");
    const textSettingsPanel = document.getElementById("text-settings-panel");
    const textFontSelect = document.getElementById("text-font");
    const textColorInput = document.getElementById("text-color");
    const sliderTextSize = document.getElementById("slider-text-size");
    const valTextSize = document.getElementById("val-text-size");
    const textShadowEnable = document.getElementById("text-shadow-enable");
    
    // 下載與清空
    const btnDownload = document.getElementById("btn-download");
    const btnClearAll = document.getElementById("btn-clear-all");

    // ----------------------------------------------------
    // 狀態管理 (App State)
    // ----------------------------------------------------
    let state = {
        bgType: "gradient", // 'gradient', 'image', 'color'
        bgColor: "#1a1b2e",
        bgImage: null,      // 載入的 Image 對象
        bgImageSrc: "",     // 內建背景或自訂上傳背景路徑
        layers: [],         // 畫布圖層列表 (包含前景圖與文字)
        selectedLayer: null, // 當前被點擊選取的圖層
        dragState: {
            active: false,
            mode: "", // 'dragging', 'rotating', 'resizing-se', 'resizing-sw', 'resizing-ne', 'resizing-nw'
            startX: 0,
            startY: 0,
            initialX: 0,
            initialY: 0,
            initialWidth: 0,
            initialHeight: 0,
            initialRotation: 0
        }
    };

    // 內建背景對應檔案名稱
    const bgFiles = {
        cyberpunk: "/static/assets/bg_cyberpunk.jpg",
        nordic: "/static/assets/bg_nordic.jpg",
        aurora: "/static/assets/bg_aurora.jpg",
        beach: "/static/assets/bg_beach.jpg"
    };

    // 預設漸層背景繪製函數
    function drawGradientBackground(ctx, width, height) {
        let grad = ctx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, "#ff7b90");
        grad.addColorStop(0.5, "#ae7bff");
        grad.addColorStop(1, "#7bc9ff");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
    }

    // ----------------------------------------------------
    // 標籤頁切換邏輯
    // ----------------------------------------------------
    tabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            tabBtns.forEach(b => b.classList.remove("active"));
            tabContents.forEach(c => c.classList.remove("active"));
            btn.classList.add("active");
            document.getElementById(btn.dataset.tab).classList.add("active");
        });
    });

    // ----------------------------------------------------
    // 核心畫布渲染器 (Canvas Render Loop)
    // ----------------------------------------------------
    function draw() {
        // 1. 清空畫布
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // 2. 繪製背景
        if (state.bgType === "gradient") {
            drawGradientBackground(ctx, canvas.width, canvas.height);
        } else if (state.bgType === "color") {
            ctx.fillStyle = state.bgColor;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        } else if (state.bgType === "image" && state.bgImage && state.bgImage.complete) {
            // 等比例鋪滿畫布 (Aspect Fill)
            const canvasRatio = canvas.width / canvas.height;
            const imgRatio = state.bgImage.width / state.bgImage.height;
            let drawW, drawH, drawX, drawY;

            if (imgRatio > canvasRatio) {
                drawH = canvas.height;
                drawW = canvas.height * imgRatio;
                drawX = (canvas.width - drawW) / 2;
                drawY = 0;
            } else {
                drawW = canvas.width;
                drawH = canvas.width / imgRatio;
                drawX = 0;
                drawY = (canvas.height - drawH) / 2;
            }
            ctx.drawImage(state.bgImage, drawX, drawY, drawW, drawH);
        } else {
            // 背景載入中或未載入時，使用深色背景
            ctx.fillStyle = "#111827";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        // 3. 依序繪製所有圖層 (Layers)
        state.layers.forEach(layer => {
            ctx.save();

            // 套用圖層基本位移與旋轉
            ctx.translate(layer.x, layer.y);
            ctx.rotate(layer.rotation);
            ctx.globalAlpha = layer.opacity;

            if (layer.type === "image") {
                // 3.1 繪製圖像圖層
                // 設定 CSS 濾鏡特效 (亮度、對比度、飽和度、羽化)
                let filters = [];
                filters.push(`brightness(${layer.brightness * 100}%)`);
                filters.push(`contrast(${layer.contrast * 100}%)`);
                filters.push(`saturate(${layer.saturation * 100}%)`);
                if (layer.feather > 0) {
                    filters.push(`blur(${layer.feather}px)`);
                }
                ctx.filter = filters.join(" ");

                // 設定立體投影陰影
                if (layer.shadow && layer.shadow.enabled) {
                    ctx.shadowColor = layer.shadow.color;
                    ctx.shadowBlur = layer.shadow.blur;
                    ctx.shadowOffsetX = layer.shadow.x;
                    ctx.shadowOffsetY = layer.shadow.y;
                } else {
                    ctx.shadowColor = "transparent";
                    ctx.shadowBlur = 0;
                    ctx.shadowOffsetX = 0;
                    ctx.shadowOffsetY = 0;
                }

                // 繪製前景圖片 (圖片中心置於 layer.x, layer.y)
                ctx.drawImage(
                    layer.img, 
                    -layer.width / 2, 
                    -layer.height / 2, 
                    layer.width, 
                    layer.height
                );
            } 
            else if (layer.type === "text") {
                // 3.2 繪製文字圖層
                ctx.font = `${layer.fontSize}px "${layer.fontFamily}"`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillStyle = layer.color;

                if (layer.textShadow) {
                    ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
                    ctx.shadowBlur = 6;
                    ctx.shadowOffsetX = 2;
                    ctx.shadowOffsetY = 3;
                } else {
                    ctx.shadowColor = "transparent";
                    ctx.shadowBlur = 0;
                    ctx.shadowOffsetX = 0;
                    ctx.shadowOffsetY = 0;
                }

                ctx.fillText(layer.text, 0, 0);

                // 計算文字的概略邊界寬高 (便於後續選取與縮放)
                const metrics = ctx.measureText(layer.text);
                layer.width = metrics.width + 20; // 稍微寬鬆點
                layer.height = layer.fontSize + 10;
            }

            ctx.restore();
        });

        // 4. 繪製選取框 (Bounding Box & Handles)
        if (state.selectedLayer) {
            const layer = state.selectedLayer;
            ctx.save();
            ctx.translate(layer.x, layer.y);
            ctx.rotate(layer.rotation);

            // 繪製虛線框
            ctx.strokeStyle = "#06b6d4";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([5, 3]);
            ctx.strokeRect(-layer.width / 2, -layer.height / 2, layer.width, layer.height);

            // 繪製旋轉手柄 (頂部上方)
            ctx.beginPath();
            ctx.moveTo(0, -layer.height / 2);
            ctx.lineTo(0, -layer.height / 2 - 20);
            ctx.strokeStyle = "#06b6d4";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([]);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(0, -layer.height / 2 - 20, 6, 0, Math.PI * 2);
            ctx.fillStyle = "#8b5cf6";
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.5;
            ctx.fill();
            ctx.stroke();

            // 繪製四個邊角的縮放手柄
            const handleSize = 8;
            const corners = [
                { x: -layer.width / 2, y: -layer.height / 2 }, // nw (左上)
                { x: layer.width / 2, y: -layer.height / 2 },  // ne (右上)
                { x: layer.width / 2, y: layer.height / 2 },   // se (右下)
                { x: -layer.width / 2, y: layer.height / 2 }   // sw (左下)
            ];

            corners.forEach(corner => {
                ctx.fillStyle = "#06b6d4";
                ctx.strokeStyle = "#ffffff";
                ctx.lineWidth = 1.5;
                ctx.fillRect(corner.x - handleSize / 2, corner.y - handleSize / 2, handleSize, handleSize);
                ctx.strokeRect(corner.x - handleSize / 2, corner.y - handleSize / 2, handleSize, handleSize);
            });

            ctx.restore();
        }
    }

    // ----------------------------------------------------
    // 圖層管理與控制面板連動
    // ----------------------------------------------------
    function addLayer(layerObj) {
        state.layers.push(layerObj);
        selectLayer(layerObj);
        draw();
    }

    function selectLayer(layer) {
        state.selectedLayer = layer;
        
        if (!layer) {
            textSettingsPanel.style.display = "none";
            return;
        }

        // 根據選取圖層類型更新編輯面板屬性
        if (layer.type === "image") {
            // 切換至「調整」標籤
            document.querySelector('[data-tab="tab-adjust"]').click();
            textSettingsPanel.style.display = "none";

            // 更新滑桿數值與顯示
            sliderOpacity.value = layer.opacity * 100;
            valOpacity.innerText = `${Math.round(layer.opacity * 100)}%`;

            sliderBrightness.value = layer.brightness * 100;
            valBrightness.innerText = `${Math.round(layer.brightness * 100)}%`;

            sliderContrast.value = layer.contrast * 100;
            valContrast.innerText = `${Math.round(layer.contrast * 100)}%`;

            sliderSaturation.value = layer.saturation * 100;
            valSaturation.innerText = `${Math.round(layer.saturation * 100)}%`;

            sliderFeather.value = layer.feather;
            valFeather.innerText = `${layer.feather}px`;

            // 陰影
            shadowEnable.checked = layer.shadow.enabled;
            if (layer.shadow.enabled) {
                shadowSettingsPanel.style.opacity = "1";
                shadowSettingsPanel.style.pointerEvents = "auto";
            } else {
                shadowSettingsPanel.style.opacity = "0.5";
                shadowSettingsPanel.style.pointerEvents = "none";
            }
            sliderShadowBlur.value = layer.shadow.blur;
            valShadowBlur.innerText = `${layer.shadow.blur}px`;
            sliderShadowX.value = layer.shadow.x;
            valShadowX.innerText = `${layer.shadow.x}px`;
            sliderShadowY.value = layer.shadow.y;
            valShadowY.innerText = `${layer.shadow.y}px`;
            shadowColorInput.value = layer.shadow.color;
        } 
        else if (layer.type === "text") {
            // 切換至「文字」標籤
            document.querySelector('[data-tab="tab-text"]').click();
            textSettingsPanel.style.display = "block";

            // 更新文字面板數值
            textInputContent.value = layer.text;
            textFontSelect.value = layer.fontFamily;
            textColorInput.value = layer.color;
            sliderTextSize.value = layer.fontSize;
            valTextSize.innerText = `${layer.fontSize}px`;
            textShadowEnable.checked = layer.textShadow;
        }

        draw();
    }

    // ----------------------------------------------------
    // 背景更換邏輯
    // ----------------------------------------------------
    bgPresets.forEach(preset => {
        preset.addEventListener("click", () => {
            bgPresets.forEach(p => p.classList.remove("active"));
            preset.classList.add("active");

            const bgType = preset.dataset.bg;
            if (bgType === "gradient") {
                state.bgType = "gradient";
                colorPickerContainer.style.display = "none";
                draw();
            } else if (bgType === "color") {
                state.bgType = "color";
                colorPickerContainer.style.display = "flex";
                state.bgColor = bgColorInput.value;
                draw();
            } else {
                // 內建圖片背景
                state.bgType = "image";
                colorPickerContainer.style.display = "none";
                const src = bgFiles[bgType];
                
                state.bgImage = new Image();
                state.bgImage.src = src;
                state.bgImage.onload = () => {
                    draw();
                };
            }
        });
    });

    bgColorInput.addEventListener("input", (e) => {
        state.bgColor = e.target.value;
        if (state.bgType === "color") {
            draw();
        }
    });

    // 上傳自訂背景
    bgImageInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            state.bgType = "image";
            state.bgImage = new Image();
            state.bgImage.src = event.target.result;
            state.bgImage.onload = () => {
                // 取消所有內建背景的 active 狀態
                bgPresets.forEach(p => p.classList.remove("active"));
                colorPickerContainer.style.display = "none";
                draw();
            };
        };
        reader.readAsDataURL(file);
        bgImageInput.value = ""; // 💡 清空背景上傳框的 value，使重複選擇同照片時依然能觸發 change 事件
    });

    // ----------------------------------------------------
    // 滑鼠/觸控事件 - Canvas 幾何轉換與互動
    // ----------------------------------------------------
    
    // 輔助函數：取得 Canvas 內部的滑鼠座標
    function getMousePos(e) {
        const rect = canvas.getBoundingClientRect();
        // 考量到 CSS 對畫布的縮放，需計算比例
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        let clientX = e.clientX;
        let clientY = e.clientY;

        // 支援觸控事件
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        }

        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY
        };
    }

    // 輔助函數：將全域滑鼠點轉換為圖層的局部座標空間 (Local Space)
    function toLocalSpace(x, y, layer) {
        const dx = x - layer.x;
        const dy = y - layer.y;
        // 反向旋轉
        const cos = Math.cos(-layer.rotation);
        const sin = Math.sin(-layer.rotation);
        return {
            x: dx * cos - dy * sin,
            y: dx * sin + dy * cos
        };
    }

    // 輔助函數：判斷滑鼠是否點擊在特定圓點(手柄)附近
    function isNear(px, py, hx, hy, size = 10) {
        return Math.abs(px - hx) <= size && Math.abs(py - hy) <= size;
    }

    canvas.addEventListener("mousedown", handleStart);
    canvas.addEventListener("touchstart", handleStart, { passive: true });

    function handleStart(e) {
        const pos = getMousePos(e);
        const mouseX = pos.x;
        const mouseY = pos.y;

        // 1. 若有選中圖層，先檢查是否點選了它的操作手柄 (變形控制項優先度最高)
        if (state.selectedLayer) {
            const layer = state.selectedLayer;
            const local = toLocalSpace(mouseX, mouseY, layer);

            // 1.1 旋轉手柄 (頂部上方 20px 處)
            if (isNear(local.x, local.y, 0, -layer.height / 2 - 20, 10)) {
                state.dragState = {
                    active: true,
                    mode: "rotating",
                    startX: mouseX,
                    startY: mouseY,
                    initialRotation: layer.rotation
                };
                return;
            }

            // 1.2 四個角的縮放手柄
            const w = layer.width;
            const h = layer.height;
            const size = 12;

            if (isNear(local.x, local.y, w / 2, h / 2, size)) {
                initDragState("resizing-se", mouseX, mouseY, layer);
                return;
            }
            if (isNear(local.x, local.y, -w / 2, h / 2, size)) {
                initDragState("resizing-sw", mouseX, mouseY, layer);
                return;
            }
            if (isNear(local.x, local.y, w / 2, -h / 2, size)) {
                initDragState("resizing-ne", mouseX, mouseY, layer);
                return;
            }
            if (isNear(local.x, local.y, -w / 2, -h / 2, size)) {
                initDragState("resizing-nw", mouseX, mouseY, layer);
                return;
            }
        }

        // 2. 如果沒有點到手柄，則由上而下尋找點擊到了哪個圖層
        let clickedLayer = null;
        for (let i = state.layers.length - 1; i >= 0; i--) {
            const layer = state.layers[i];
            const local = toLocalSpace(mouseX, mouseY, layer);

            if (Math.abs(local.x) <= layer.width / 2 && Math.abs(local.y) <= layer.height / 2) {
                clickedLayer = layer;
                break;
            }
        }

        if (clickedLayer) {
            // 選中圖層
            selectLayer(clickedLayer);
            
            // 將此圖層移到最上方 (最上層渲染，類似圖層順序)
            state.layers = state.layers.filter(l => l !== clickedLayer);
            state.layers.push(clickedLayer);

            initDragState("dragging", mouseX, mouseY, clickedLayer);
        } else {
            // 點擊空白處，取消選取
            selectLayer(null);
        }
        draw();
    }

    function initDragState(mode, mouseX, mouseY, layer) {
        state.dragState = {
            active: true,
            mode: mode,
            startX: mouseX,
            startY: mouseY,
            initialX: layer.x,
            initialY: layer.y,
            initialWidth: layer.width,
            initialHeight: layer.height,
            initialRotation: layer.rotation
        };
    }

    window.addEventListener("mousemove", handleMove);
    window.addEventListener("touchmove", handleMove, { passive: false });

    function handleMove(e) {
        if (!state.dragState.active || !state.selectedLayer) return;

        // 防止手機觸控拖曳時網頁跟著捲動
        if (e.type === "touchmove") {
            e.preventDefault();
        }

        const pos = getMousePos(e);
        const mouseX = pos.x;
        const mouseY = pos.y;
        const drag = state.dragState;
        const layer = state.selectedLayer;

        if (drag.mode === "dragging") {
            // 拖曳移動
            layer.x = drag.initialX + (mouseX - drag.startX);
            layer.y = drag.initialY + (mouseY - drag.startY);
        } 
        else if (drag.mode === "rotating") {
            // 計算滑鼠相對於中心點的角度
            const angle = Math.atan2(mouseY - layer.y, mouseX - layer.x);
            // 修正 90 度，因為旋轉手柄在上方
            layer.rotation = angle + Math.PI / 2;
        } 
        else if (drag.mode.startsWith("resizing")) {
            // 縮放圖層 (等比例縮放)
            const local = toLocalSpace(mouseX, mouseY, layer);
            
            // 根據不同邊角手柄計算新大小
            // 我們採用滑鼠與中心點的距離相對於初始距離的倍率，進行完美的等比例縮放
            const initialDist = Math.sqrt(Math.pow(drag.initialWidth / 2, 2) + Math.pow(drag.initialHeight / 2, 2));
            const currentDist = Math.sqrt(Math.pow(local.x, 2) + Math.pow(local.y, 2));
            const scaleRatio = currentDist / initialDist;

            // 限制最小尺寸，避免縮到消失
            const newWidth = Math.max(30, drag.initialWidth * scaleRatio);
            const newHeight = Math.max(30, drag.initialHeight * scaleRatio);

            layer.width = newWidth;
            layer.height = newHeight;
        }

        draw();
    }

    window.addEventListener("mouseup", handleEnd);
    window.addEventListener("touchend", handleEnd);

    function handleEnd() {
        state.dragState.active = false;
    }

    // 鍵盤快速鍵 - 按 Delete/Backspace 刪除所選圖層
    window.addEventListener("keydown", (e) => {
        if (state.selectedLayer && (e.key === "Delete" || e.key === "Backspace")) {
            // 如果焦點在文字輸入框，不進行刪除圖層操作
            if (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "SELECT") {
                return;
            }
            
            // 刪除圖層
            state.layers = state.layers.filter(l => l !== state.selectedLayer);
            
            // 如果是 Image，也移除左邊的縮圖
            const id = state.selectedLayer.id;
            const thumb = document.querySelector(`.thumbnail-wrapper[data-id="${id}"]`);
            if (thumb) thumb.remove();
            
            // 如果縮圖庫空了，隱藏縮圖容器
            if (foregroundThumbnails.children.length === 0) {
                layerContainer.style.display = "none";
            }

            selectLayer(null);
            draw();
        }
    });

    // ----------------------------------------------------
    // 圖層參數即時調整 (Sliders Binding)
    // ----------------------------------------------------
    function updateActiveLayerProp(key, value) {
        if (state.selectedLayer && state.selectedLayer.type === "image") {
            state.selectedLayer[key] = value;
            draw();
        }
    }

    sliderOpacity.addEventListener("input", (e) => {
        const val = e.target.value / 100;
        valOpacity.innerText = `${e.target.value}%`;
        updateActiveLayerProp("opacity", val);
    });

    sliderBrightness.addEventListener("input", (e) => {
        const val = e.target.value / 100;
        valBrightness.innerText = `${e.target.value}%`;
        updateActiveLayerProp("brightness", val);
    });

    sliderContrast.addEventListener("input", (e) => {
        const val = e.target.value / 100;
        valContrast.innerText = `${e.target.value}%`;
        updateActiveLayerProp("contrast", val);
    });

    sliderSaturation.addEventListener("input", (e) => {
        const val = e.target.value / 100;
        valSaturation.innerText = `${e.target.value}%`;
        updateActiveLayerProp("saturation", val);
    });

    // 羽化
    sliderFeather.addEventListener("input", (e) => {
        const val = parseInt(e.target.value);
        valFeather.innerText = `${val}px`;
        updateActiveLayerProp("feather", val);
    });

    // 立體陰影開關與屬性
    shadowEnable.addEventListener("change", (e) => {
        const enabled = e.target.checked;
        if (enabled) {
            shadowSettingsPanel.style.opacity = "1";
            shadowSettingsPanel.style.pointerEvents = "auto";
        } else {
            shadowSettingsPanel.style.opacity = "0.5";
            shadowSettingsPanel.style.pointerEvents = "none";
        }

        if (state.selectedLayer && state.selectedLayer.type === "image") {
            state.selectedLayer.shadow.enabled = enabled;
            draw();
        }
    });

    function updateActiveShadowProp(key, value) {
        if (state.selectedLayer && state.selectedLayer.type === "image" && state.selectedLayer.shadow) {
            state.selectedLayer.shadow[key] = value;
            draw();
        }
    }

    sliderShadowBlur.addEventListener("input", (e) => {
        const val = parseInt(e.target.value);
        valShadowBlur.innerText = `${val}px`;
        updateActiveShadowProp("blur", val);
    });

    sliderShadowX.addEventListener("input", (e) => {
        const val = parseInt(e.target.value);
        valShadowX.innerText = `${val}px`;
        updateActiveShadowProp("x", val);
    });

    sliderShadowY.addEventListener("input", (e) => {
        const val = parseInt(e.target.value);
        valShadowY.innerText = `${val}px`;
        updateActiveShadowProp("y", val);
    });

    shadowColorInput.addEventListener("input", (e) => {
        updateActiveShadowProp("color", e.target.value);
    });

    // ----------------------------------------------------
    // 文字圖層管理
    // ----------------------------------------------------
    btnAddText.addEventListener("click", () => {
        const text = textInputContent.value.trim();
        if (!text) return;

        const newTextLayer = {
            id: "layer_" + Date.now(),
            type: "text",
            text: text,
            x: canvas.width / 2,
            y: canvas.height / 2,
            width: 150,  // 預設寬高，會在 draw 時依據 measureText 動態更新
            height: 40,
            rotation: 0,
            opacity: 1.0,
            fontSize: 36,
            fontFamily: "Noto Sans TC",
            color: "#ffffff",
            textShadow: true
        };

        addLayer(newTextLayer);
        textInputContent.value = ""; // 清空輸入框
    });

    // 文字屬性連動更新
    textInputContent.addEventListener("input", (e) => {
        if (state.selectedLayer && state.selectedLayer.type === "text") {
            state.selectedLayer.text = e.target.value;
            draw();
        }
    });

    textFontSelect.addEventListener("change", (e) => {
        if (state.selectedLayer && state.selectedLayer.type === "text") {
            state.selectedLayer.fontFamily = e.target.value;
            draw();
        }
    });

    textColorInput.addEventListener("input", (e) => {
        if (state.selectedLayer && state.selectedLayer.type === "text") {
            state.selectedLayer.color = e.target.value;
            draw();
        }
    });

    sliderTextSize.addEventListener("input", (e) => {
        const size = parseInt(e.target.value);
        valTextSize.innerText = `${size}px`;
        if (state.selectedLayer && state.selectedLayer.type === "text") {
            state.selectedLayer.fontSize = size;
            draw();
        }
    });

    textShadowEnable.addEventListener("change", (e) => {
        if (state.selectedLayer && state.selectedLayer.type === "text") {
            state.selectedLayer.textShadow = e.target.checked;
            draw();
        }
    });

    // ----------------------------------------------------
    // API 對接 - 上傳前景圖片與 AI 去背
    // ----------------------------------------------------
    
    // 觸發上傳
    dropZone.addEventListener("click", () => imageInput.click());

    imageInput.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (file) {
            handleImageUpload(file);
            imageInput.value = ""; // 💡 清空去背上傳框的 value，確保第二次選取同檔案或去背失敗後再次上傳均能觸發 change 事件
        }
    });

    // 拖曳上傳
    dropZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.classList.add("dragover");
    });

    dropZone.addEventListener("dragleave", () => {
        dropZone.classList.remove("dragover");
    });

    dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("dragover");
        const file = e.dataTransfer.files[0];
        if (file) handleImageUpload(file);
    });

    async function handleImageUpload(file) {
        if (!file.type.startsWith("image/")) {
            alert("請上傳圖片檔案！");
            return;
        }

        // 1. 顯示去背處理狀態
        statusContainer.style.display = "flex";
        statusText.innerText = "正在傳送檔案至 AI 伺服器去背中...";
        
        // 2. 建立 FormData 傳送圖片
        const formData = new FormData();
        formData.append("file", file);

        try {
            // 發送去背請求
            const response = await fetch("/api/remove-bg", {
                method: "POST",
                body: formData
            });

            if (!response.ok) {
                throw new Error("伺服器去背失敗，請確認圖片內容。");
            }

            // 3. 取得去背後的透明 PNG 圖片 Blob
            const blob = await response.blob();
            const imageUrl = URL.createObjectURL(blob);
            
            // 4. 載入圖片並渲染至 Canvas
            const img = new Image();
            img.src = imageUrl;
            img.onload = () => {
                // 計算適當初始大小 (不超過畫布的 60%)
                let w = img.width;
                let h = img.height;
                const maxDim = Math.min(canvas.width, canvas.height) * 0.6;
                
                if (w > maxDim || h > maxDim) {
                    if (w > h) {
                        h = (maxDim / w) * h;
                        w = maxDim;
                    } else {
                        w = (maxDim / h) * w;
                        h = maxDim;
                    }
                }

                // 建立新的圖像圖層對象
                const layerId = "layer_" + Date.now();
                const newLayer = {
                    id: layerId,
                    type: "image",
                    img: img,
                    src: imageUrl,
                    x: canvas.width / 2,
                    y: canvas.height / 2,
                    width: w,
                    height: h,
                    rotation: 0,
                    opacity: 1.0,
                    brightness: 1.0,
                    contrast: 1.0,
                    saturation: 1.0,
                    feather: 0,
                    shadow: {
                        enabled: false,
                        blur: 15,
                        x: 5,
                        y: 10,
                        color: "#000000"
                    }
                };

                // 將圖層加入
                addLayer(newLayer);

                // 5. 新增縮圖至控制面板
                addThumbnail(layerId, imageUrl);

                // 隱藏載入提示
                statusContainer.style.display = "none";
            };
            img.onerror = () => {
                console.error("載入去背透明圖片失敗");
                statusText.innerText = "😢 載入去背圖片失敗";
                setTimeout(() => {
                    statusContainer.style.display = "none";
                }, 3000);
            };

        } catch (error) {
            console.error("去背出錯:", error);
            statusText.innerText = "😢 去背失敗，請重試！";
            setTimeout(() => {
                statusContainer.style.display = "none";
            }, 3000);
        }
    }

    // 縮圖庫管理
    function addThumbnail(id, src) {
        layerContainer.style.display = "block";

        // 先移除其他縮圖的 active 狀態，保持最新的縮圖為唯一選取狀態
        document.querySelectorAll(".thumbnail-wrapper").forEach(t => t.classList.remove("active"));

        const wrapper = document.createElement("div");
        wrapper.className = "thumbnail-wrapper active";
        wrapper.dataset.id = id;

        const img = document.createElement("img");
        img.src = src;

        wrapper.appendChild(img);
        
        // 點擊縮圖切換選取該圖層
        wrapper.addEventListener("click", () => {
            // 移除其他縮圖的 active 狀態
            document.querySelectorAll(".thumbnail-wrapper").forEach(t => t.classList.remove("active"));
            wrapper.classList.add("active");

            const targetLayer = state.layers.find(l => l.id === id);
            if (targetLayer) {
                selectLayer(targetLayer);
            }
        });

        foregroundThumbnails.appendChild(wrapper);
    }

    // 當從畫布內部點擊選取圖層時，同步更新左側縮圖的 active 狀態
    function syncThumbnailActive() {
        document.querySelectorAll(".thumbnail-wrapper").forEach(t => t.classList.remove("active"));
        if (state.selectedLayer && state.selectedLayer.type === "image") {
            const thumb = document.querySelector(`.thumbnail-wrapper[data-id="${state.selectedLayer.id}"]`);
            if (thumb) thumb.classList.add("active");
        }
    }

    canvas.addEventListener("mousedown", syncThumbnailActive);
    canvas.addEventListener("touchstart", syncThumbnailActive, { passive: true });

    // ----------------------------------------------------
    // 清空與下載成品
    // ----------------------------------------------------
    
    // 清空畫布
    btnClearAll.addEventListener("click", () => {
        if (confirm("您確定要清除畫布上的所有物件嗎？")) {
            state.layers = [];
            selectLayer(null);
            foregroundThumbnails.innerHTML = "";
            layerContainer.style.display = "none";
            draw();
        }
    });

    // 下載成品照片 (完美的圖片導出)
    btnDownload.addEventListener("click", () => {
        // 1. 下載前先取消選取圖層，避免把藍色虛線選取框和操作手柄也畫進照片裡！
        const lastSelected = state.selectedLayer;
        selectLayer(null);
        draw(); // 重新繪製無框版本

        // 2. 轉換為高品質圖片 Data URL
        const dataUrl = canvas.toDataURL("image/png", 1.0);

        // 3. 建立下載錨點下載
        const link = document.createElement("a");
        link.download = `CreativeStudio_Composition_${Date.now()}.png`;
        link.href = dataUrl;
        link.click();

        // 4. 下載後再把原本選取的圖層框還原回來，方便繼續編輯
        if (lastSelected) {
            selectLayer(lastSelected);
        }
    });

    // ----------------------------------------------------
    // 初始化首頁渲染
    // ----------------------------------------------------
    draw();
});
