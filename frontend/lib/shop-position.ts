/** A shop's point sets every delivery fee, so a rough fix is refused rather than saved. */
const MAX_ACCURACY_M = 1_000;
const TYPE_INSTEAD = "Stand at the shop with a phone and try again, or copy the latitude and longitude from a maps app.";

/** The browser's GPS position, or an Error with a message to show beside the button. */
export function shopPosition(): Promise<{ lat: number; lng: number; accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error(`This browser can't share its location. ${TYPE_INSTEAD}`));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (coords.accuracy > MAX_ACCURACY_M) reject(new Error(`This device only gave a rough location. ${TYPE_INSTEAD}`));
        else resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy });
      },
      (error) =>
        reject(new Error(error.code === error.PERMISSION_DENIED ? "Location is blocked. Allow it for this site in your browser and device settings, then try again." : `We couldn't find your location. ${TYPE_INSTEAD}`)),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 },
    );
  });
}
