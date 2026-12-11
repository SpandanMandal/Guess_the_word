import base64
import io
from contextlib import asynccontextmanager
from pathlib import Path

import numpy as np
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image, UnidentifiedImageError
import tensorflow as tf

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "cnn_mnist.keras"
STATIC_DIR = BASE_DIR / "static"

model: tf.keras.Model | None = None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global model
    if not MODEL_PATH.exists():
        raise RuntimeError(f"Model file not found at {MODEL_PATH}")
    model = tf.keras.models.load_model(MODEL_PATH)
    yield
    model = None


app = FastAPI(title="Chalkboard Digit Studio", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


def preprocess_digit_image(image_bytes: bytes) -> tuple[np.ndarray, Image.Image]:
    """Run the exact MNIST-style preprocessing pipeline on uploaded image bytes."""
    try:
        with Image.open(io.BytesIO(image_bytes)) as img:
            # 1. Composite onto solid white background so transparent PNGs do not turn solid black
            white_bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
            gray_img = Image.alpha_composite(white_bg, img.convert("RGBA")).convert("L")
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=400, detail="Could not read the uploaded image.") from exc

    # 2. Convert to NumPy array and invert if light background with dark ink
    img_array = np.array(gray_img, dtype=np.uint8)
    if np.mean(img_array) > 127:
        img_array = 255 - img_array

    # 3. Crop to foreground bounding box (> 20), resize longest side to 20px, center on 28x28 black canvas
    coords = np.argwhere(img_array > 20)
    if coords.size > 0:
        y_min, x_min = coords.min(axis=0)
        y_max, x_max = coords.max(axis=0)
        cropped = Image.fromarray(img_array[y_min : y_max + 1, x_min : x_max + 1])

        width, height = cropped.size
        if width >= height:
            new_width = 20
            new_height = max(1, round(height * (20.0 / width)))
        else:
            new_height = 20
            new_width = max(1, round(width * (20.0 / height)))

        resized = cropped.resize((new_width, new_height), Image.Resampling.LANCZOS)
        canvas = Image.new("L", (28, 28), 0)
        paste_x = (28 - new_width) // 2
        paste_y = (28 - new_height) // 2
        canvas.paste(resized, (paste_x, paste_y))
    else:
        canvas = Image.fromarray(img_array).resize((28, 28), Image.Resampling.LANCZOS)

    # 4. Normalize to [0, 1] float32 and reshape to (1, 28, 28, 1)
    normalized = np.array(canvas, dtype=np.float32) / 255.0
    tensor = normalized.reshape(1, 28, 28, 1)
    return tensor, canvas


def encode_pil_to_base64(image: Image.Image) -> str:
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return base64.b64encode(buffer.getvalue()).decode("ascii")


@app.get("/")
async def serve_index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/health")
async def health_check():
    return {"status": "ok", "model_loaded": model is not None}


@app.post("/predict")
async def predict_digit(file: UploadFile = File(...)):
    if model is None:
        raise HTTPException(status_code=503, detail="Model is not loaded yet.")

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="No image data received.")

    tensor, processed_canvas = preprocess_digit_image(image_bytes)

    if float(np.max(tensor)) <= 0.05:
        raise HTTPException(
            status_code=400,
            detail="The blackboard is empty—chalk up a digit first!",
        )

    predictions = model(tensor, training=False).numpy()
    probs = [float(p) for p in predictions[0]]
    digit = int(np.argmax(predictions[0]))
    confidence = round(probs[digit] * 100.0, 2)

    return {
        "digit": digit,
        "confidence": confidence,
        "probabilities": probs,
        "processed_image_base64": encode_pil_to_base64(processed_canvas),
    }
