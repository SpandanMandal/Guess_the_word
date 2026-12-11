# Chalkboard Digit Recognition App

An interactive full-stack web application built around `cnn_mnist.keras` using **FastAPI**, **Uvicorn**, **TensorFlow/Keras**, and an HTML5 Canvas chalkboard UI. Draw any single handwritten digit (`0–9`) on the slate blackboard and watch the app recognize it in real time with confidence reactions, a live 0–9 probability spotlight strip, and a `28×28` MNIST input snapshot.

## Project Structure

```text
.
├── app.py                  # FastAPI backend & preprocessing/inference pipeline
├── cnn_mnist.keras         # Trained Keras CNN model (1, 28, 28, 1) -> (1, 10)
├── requirements.txt        # Python dependencies
├── .gitignore
├── README.md
└── static/
    ├── index.html          # Chalkboard Studio UI
    ├── style.css           # Blackboard, wood-frame & stage styling
    └── app.js              # Drawing controls, API calls, confetti & animations
```

## Setup & Running Locally

> **Note:** TensorFlow requires Python 3.9–3.12 (Python 3.12 recommended).

1. **Create and activate a virtual environment**

   On Windows (PowerShell):
   ```powershell
   py -3.12 -m venv .venv
   .\.venv\Scripts\Activate.ps1
   ```

   On macOS / Linux:
   ```bash
   python3.12 -m venv .venv
   source .venv/bin/activate
   ```

2. **Install dependencies**

   ```bash
   pip install -r requirements.txt
   ```

3. **Start the application**

   ```bash
   uvicorn app:app --reload
   ```

4. **Open in your browser**

   Visit [http://localhost:8000](http://localhost:8000), chalk up a digit on the blackboard, and click **Predict** (or press `Enter`).

## Deploying on Render

The repository includes [render.yaml](render.yaml) and [.python-version](.python-version) (`3.12.10`).

- **Blueprint deploy:** Connect the GitHub repository in Render (**New + → Blueprint**), and Render will pick up `render.yaml` automatically.
- **Manual Web Service:**
  - **Runtime:** Python 3 (uses `.python-version` = `3.12.10`)
  - **Build Command:** `pip install -r requirements.txt`
  - **Start Command:** `uvicorn app:app --host 0.0.0.0 --port $PORT`
  - **Health Check Path:** `/health`
