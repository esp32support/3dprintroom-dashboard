# TEMPORARY read-only step: print the exact printKey the dashboard used for isus_2_zlijeb.
_secret = os.environ["FILAMENT_SYNC_SECRET"]
_data = api_get("https://3dprintroom-dashboard.pages.dev/api/deduction-audit", _secret)
for _e in _data.get("entries", []):
    if "isus_2_zlijeb" in json.dumps(_e):
        print("ONEOFF", _e.get("ts", "")[:19], _e.get("event"), _e.get("printKey"), _e.get("sourceHex"), _e.get("filamentColor"), _e.get("delta"))
