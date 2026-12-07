## DEV BUILD — Stage 3: Driving & navigation

- Added mapped speed-limit lookup from OpenStreetMap, configurable overspeed threshold, spoken warning, optional sound and short vibration.
- Added average and maximum trip speed, GPS accuracy display, alternative-route switching, off-route detection and automatic recalculation.
- Added lane hints when the router returns usable lane data; existing route preview, ETA, turn and roundabout guidance retained.
- Added vehicle-profile preference controls. The public OSRM router still uses its standard driving profile.
- Reworked search and place selection into a Waze-inspired top search dock, category chips, readable place cards and light destination sheet.
- Nearby business search now prioritises distance and filters normal results to 3 km before offering wider search.
- Speed limits, lane data and business coverage depend on OpenStreetMap/router coverage; unavailable data is not fabricated.

