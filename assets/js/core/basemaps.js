/* Mapas base por teselas (Web Mercator). Los usan ArMAPS y Altimetría. */
export const BASEMAPS = [
  { id: "streets", label: "Calles", url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", options: { maxZoom: 19, attribution: "&copy; OpenStreetMap" } },
  { id: "light", label: "Claro", url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", options: { maxZoom: 16, attribution: "Tiles &copy; Esri" } },
  { id: "dark", label: "Oscuro", url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", options: { maxZoom: 16, attribution: "Tiles &copy; Esri" } },
  { id: "satellite", label: "Satélite", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", options: { maxZoom: 19, attribution: "Tiles &copy; Esri" } },
  { id: "topographic", label: "Topográfico", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", options: { maxZoom: 19, attribution: "Tiles &copy; Esri" } },
  { id: "terrain", label: "Relieve", url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", options: { maxZoom: 17, attribution: "OpenTopoMap" } }
];
