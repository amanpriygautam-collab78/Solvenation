# Solvenation Local Admin (`/solvenation-admin`)

A separate, local-only admin dashboard bound strictly to `127.0.0.1:4100`.
It is **not** linked from the public Solvenation website and reads/writes `solvenation-pipeline/pipeline.db`, `config.yaml`, `sources.yaml`, and `data/live/problems.json`.

## Start in one command

```powershell
cd solvenation-admin
.\start_admin.bat
```

Open: `http://127.0.0.1:4100`
Demo sign-in: `solvenation@gmail.com` / `123456`
