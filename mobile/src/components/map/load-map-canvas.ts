/** In a file of its own because Jest cannot run `import()`: tests replace this module. */
export const loadMapCanvas = () => import("./map-canvas").then((module) => ({ default: module.MapCanvas }));
