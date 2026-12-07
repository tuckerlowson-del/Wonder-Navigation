## DEV BUILD — Stage 4: Road safety & reports

- Added shared community reports for potholes, floods, accidents, roadworks, dangerous roads, traffic disruptions and road closures.
- Reports use a Cloudflare Worker + D1 backend, type-based expiry, and a 24-hour per-IP submission cap.
- Added one-vote-per-device confirmation / not-accurate voting and nearby report markers.
- Added official SANRAL i-TRAFFIC Gauteng portal shortcut and incident hotline. The official API requires a developer key, so the app does not present unverified data as an official feed.
- Improved U-Save search aliases and branch-name matching; free OSM/Overpass searches a wider catchment while nearby results remain within 3 km.
- If the free map index has no U-Save listing, the official store locator is linked as a fallback.
- Community reports are not official or emergency alerts; OpenStreetMap coverage varies.
