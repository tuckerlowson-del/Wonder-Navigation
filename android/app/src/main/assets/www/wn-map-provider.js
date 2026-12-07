(function () {
  "use strict";

  // NovaNav's single map-style registry. OpenFreeMap's public vector styles
  // are keyless and provide the OpenMapTiles building layer used for 3D.
  // Esri imagery/topographic layers are separate, explicitly attributed
  // raster styles. Do not add Carto, MapTiler, Mapbox or Stadia URLs here.
  var vectorDark = "https://tiles.openfreemap.org/styles/fiord";
  var vectorStreet = "https://tiles.openfreemap.org/styles/liberty";
  var vectorBright = "https://tiles.openfreemap.org/styles/bright";

  function rasterStyle(name, sources, layers, background) {
    return {
      version: 8,
      name: name,
      sources: sources,
      layers: [{ id: "background", type: "background", paint: { "background-color": background || "#101820" } }].concat(layers)
    };
  }

  var imagery = {
    type: "raster",
    tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
    tileSize: 256,
    attribution: "Imagery © Esri",
    maxzoom: 19
  };
  var reference = {
    type: "raster",
    tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"],
    tileSize: 256,
    attribution: "Reference © Esri",
    maxzoom: 19
  };

  window.__NOVANAV_MAP_STYLES = {
    dark: vectorDark,
    night: vectorDark,
    vector: vectorStreet,
    liberty: vectorStreet,
    bright: vectorBright,
    city3d: vectorDark,
    demo: vectorDark,
    satellite: rasterStyle("NovaNav Satellite", { esri_imagery: imagery }, [
      { id: "esri_imagery", type: "raster", source: "esri_imagery" }
    ], "#101820"),
    hybrid: rasterStyle("NovaNav Hybrid", { esri_imagery: imagery, esri_reference: reference }, [
      { id: "esri_imagery", type: "raster", source: "esri_imagery" },
      { id: "esri_reference", type: "raster", source: "esri_reference" }
    ], "#101820"),
    terrain: rasterStyle("NovaNav Terrain", {
      esri_topo: {
        type: "raster",
        tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        attribution: "Map data and imagery © Esri and its contributors",
        maxzoom: 19
      }
    }, [
      { id: "esri_topo", type: "raster", source: "esri_topo" }
    ], "#101820")
  };

  window.__NOVANAV_MAP_PROVIDER_INFO = {
    vector: "OpenFreeMap · OpenStreetMap-derived vector tiles",
    imagery: "Esri World Imagery",
    hybrid: "Esri World Imagery + Esri reference labels",
    terrain: "Esri World Topographic Map",
    keyRequired: false
  };
  // Compatibility names used by existing app helpers.
  window.__WN_OSM_DARK = vectorDark;
  window.__WN_OPEN_DARK = vectorDark;
  window.__WN_RASTER_DARK = vectorDark;
})();
