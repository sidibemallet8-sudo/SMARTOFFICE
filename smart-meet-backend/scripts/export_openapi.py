from __future__ import annotations

import json
from pathlib import Path

from app.core.config import Settings
from app.main import create_app


def main() -> None:
    settings = Settings(
        app_env="development",
        allow_dev_auth=False,
        auth_mode="central_jwt",
        smartoffice_jwt_issuer="smartoffice-backend",
        smartoffice_jwt_audience="smartoffice-clients",
        livekit_url="wss://octa-nmxvt0o4.livekit.cloud",
    )
    app = create_app(settings)
    schema = app.openapi()

    output_path = Path(__file__).resolve().parent.parent / "docs" / "openapi.json"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(schema, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"OpenAPI schema exported to {output_path}")


if __name__ == "__main__":
    main()
