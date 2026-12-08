# One-command launcher for HP LubePulse (serves built React UI + FastAPI ML API on http://127.0.0.1:8000)
Write-Host "Starting HP LubePulse on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
Set-Location "f:\Career Agent"
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
