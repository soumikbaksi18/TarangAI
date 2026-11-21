# TarangAI Backend (FastAPI)

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in Sarvam + Cashfree keys
fastapi dev app/main.py   # http://localhost:8000, docs at /docs
pytest
```

Layout:

- `app/main.py`: app, CORS, router mount
- `app/core/config.py`: settings loaded from `.env`
- `app/api/routes/`: one module per router, registered in `app/api/router.py`
- `app/services/`: Sarvam / Cashfree clients go here
- `app/schemas/`: Pydantic request/response models
