#!/usr/bin/env python3
"""Write public browser configuration for the Pages artifact."""
import json
import os
import sys
from pathlib import Path

config = {"token": os.getenv("POSTHOG_PROJECT_TOKEN", ""), "host": os.getenv("POSTHOG_HOST", "")}
if not all(config.values()):
    print("PostHog configuration is missing; website analytics are disabled.", file=sys.stderr)
    config = None
Path("assets/posthog-config.js").write_text(
    "window.SITE_POSTHOG_CONFIG = " + json.dumps(config) + ";\n", encoding="utf-8"
)
