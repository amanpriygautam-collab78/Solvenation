# Solvenation Pipeline (Python)

A separate, polite Python pipeline that collects real Indian public information (news, tenders, civic complaints, public records) and turns software-fixable problems into `Problem` cards for Solvenation.

## Quick start (Stage 1)

```powershell
cd solvenation-pipeline
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
python run_stage1.py
```

- See `SETUP_KEYS.md` for optional API keys (Stage 1 news RSS + GDELT work immediately with **zero keys**).
- Edit `config.yaml` to change the target Indian cities/states or switch AI between Gemini free tier and local Ollama.
- Edit `sources.yaml` to turn individual sources on or off.
