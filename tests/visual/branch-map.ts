import type { Page } from "playwright";

// Fixed local vector data exercises the same worker as Liberty without sending test traffic.
export async function stubBranchMap(page: Page, failed = false) {
  await page.route("https://tiles.openfreemap.org/**", (route) => {
    if (failed || !route.request().url().endsWith("/styles/liberty")) return route.abort();
    return route.fulfill({
      json: {
        version: 8,
        sources: {
          zone: {
            type: "geojson",
            data: {
              type: "LineString",
              coordinates: [
                [-105, 22],
                [-99, 27],
              ],
            },
          },
        },
        layers: [
          { id: "land", type: "background", paint: { "background-color": "rgb(220, 235, 232)" } },
          {
            id: "road",
            type: "line",
            source: "zone",
            paint: { "line-color": "white", "line-width": 5 },
          },
        ],
      },
    });
  });
}
