# Wonder Navigation — third-party notices

This file records provider credits and selected software notices identified in the current source and the examined Android APK. Provider service terms are separate from software licences. This is not legal advice or a complete licence audit of every npm/Gradle dependency.

## Map data

- © OpenStreetMap contributors. OpenStreetMap data is made available under the Open Database License (ODbL) 1.0.
- Attribution and licence: https://www.openstreetmap.org/copyright
- ODbL text: https://opendatacommons.org/licenses/odbl/1-0/

## Map rendering

- MapLibre GL JS is distributed under the BSD 3-Clause licence. The examined APK bundles MapLibre GL JS v5.24.1; its bundled JavaScript header links to the full licence.
- Project: https://github.com/maplibre/maplibre-gl-js
- Versioned licence: https://github.com/maplibre/maplibre-gl-js/blob/v5.24.1/LICENSE.txt
- The full upstream licence text is reproduced below for the bundled MapLibre GL JS component.

## Vector tiles and styles

- The web app uses OpenFreeMap hosted vector styles. OpenFreeMap requires attribution; its current guidance says MapLibre adds attribution automatically. Keep the MapLibre attribution control enabled and visible.
- Project and attribution guidance: https://openfreemap.org/
- Terms of service: https://openfreemap.org/tos/
- OpenFreeMap's current project page describes the project as MIT-licensed; styles and underlying data have their own stated licences. This does not replace the OSM data attribution above.

## Esri map services and imagery

- The app's satellite imagery source is Esri World Imagery. The service metadata currently reports the service-wide credit: “Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community.” The World Imagery item says provider/date/resolution/source citations can depend on the imagery at a particular location and scale; preserve the map attribution control and check location-specific citations where available.
- World Imagery item: https://goto.arcgisonline.com/maps/World_Imagery
- Service metadata: https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer?f=pjson
- The Android bundled dark basemap also uses Esri Canvas World Dark Gray Base and Reference. Both service metadata records currently return: “Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community.” The bundled map style shows this credit once for the combined base and reference layers.
- Base service: https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer
- Reference service: https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer
- Provider content, credits, and terms may change. These service credits do not establish permission for every use or constitute legal clearance.

## Weather data

- Forecast data is requested from the Open-Meteo API: https://open-meteo.com/
- Open-Meteo data is offered under Creative Commons Attribution 4.0 International (CC BY 4.0): https://creativecommons.org/licenses/by/4.0/
- Attribution should appear next to weather values: “Weather data by Open-Meteo.com”, linked to https://open-meteo.com/ . The interface rounds temperature and maps weather codes to short labels.
- Important: the CC BY data licence and permission to use the Free API are separate. Open-Meteo's current Free API terms limit it to non-commercial purposes, set limits of 10,000 calls/day, 5,000/hour and 600/minute, and explicitly list commercial products or promotional activities as commercial use. A free-to-users app is not automatically non-commercial. Confirm the intended use with Open-Meteo or use a suitable commercial plan before commercial operation or promotion.
- Terms: https://open-meteo.com/en/terms
- Commercial plans: https://open-meteo.com/en/pricing

## Search and routing services

- Photon geocoding: https://photon.komoot.io/
- Nominatim geocoding: https://nominatim.org/
- Nominatim usage policy: https://operations.osmfoundation.org/policies/nominatim/
- OpenStreetMap Overpass API: https://wiki.openstreetmap.org/wiki/Overpass_API
- OSRM routing service: https://project-osrm.org/
- These community and public services may have rate limits, variable availability and incomplete local coverage. Commercial deployment at scale should use contracted providers or self-hosted services and comply with each provider's current terms.

## MapLibre GL JS v5.24.1 — BSD 3-Clause and bundled notices

Copyright (c) 2023, MapLibre contributors

All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of MapLibre GL JS nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS “AS IS” AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

Contains code from mapbox-gl-js v1.13 and earlier. Version v1.13 and earlier are licensed under BSD-3-Clause.

Copyright (c) 2020, Mapbox

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of Mapbox GL JS nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS “AS IS” AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

Contains code from glfx.js.

Copyright (C) 2011 by Evan Wallace

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Contains a portion of d3-color (https://github.com/d3/d3-color).

Copyright 2010–2016 Mike Bostock

All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the author nor the names of contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS “AS IS” AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

---

These notices identify use and credits found in the reviewed source and artifact. They do not confirm complete dependency coverage, provider-term compliance, ownership, or legal clearance. Reviews and ratings are not supplied by OpenStreetMap and are not fabricated by Wonder Navigation.
