export interface Position {
  latitude: number;
  longitude: number;
  accuracy: number;
}

const messages: Record<number, string> = {
  1: "Location permission was denied. Allow it in your browser settings and retry.",
  2: "Your device could not find its location. Turn on location services and retry.",
  3: "Finding your location took too long. Retry near a window.",
};

export function getPosition(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("This browser cannot share location"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: p.coords.accuracy }),
      (err) => reject(new Error(messages[err.code] ?? "Could not get your location")),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  });
}
