import { useEffect } from "react";
import { refreshIncidents, refreshRoad } from "@/lib/nav/client-actions";
import { readWeather } from "@/lib/nav/server-fns";
import { useNav } from "@/lib/nav/store";

export function useWorld() {
  const theme = useNav((s) => s.settings.theme);

  useEffect(() => {
    let live = true;
    void Promise.resolve(useNav.persist.rehydrate()).finally(() => {
      if (live) useNav.getState().setHydrated(true);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      useNav.getState().setGpsStatus("unsupported");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const state = useNav.getState();
        if (state.session?.preview && state.session.phase === "drive") return;
        const heading = Number.isFinite(pos.coords.heading ?? NaN) ? pos.coords.heading : null;
        const speed = Number.isFinite(pos.coords.speed ?? NaN) ? pos.coords.speed : null;
        state.setFix({
          lng: pos.coords.longitude,
          lat: pos.coords.latitude,
          accuracy: pos.coords.accuracy,
          heading,
          speedMps: speed != null && speed >= 0 ? speed : null,
          at: pos.timestamp || Date.now(),
          source: "gps",
        });
        state.setGpsStatus("live");
      },
      (err) => {
        const status = err.code === err.PERMISSION_DENIED ? "denied" : "unavailable";
        useNav.getState().setGpsStatus(status);
      },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refreshIncidents(), 800);
    };
    schedule();
    const unsub = useNav.subscribe((state, prev) => {
      const moved =
        Math.abs(state.view.lat - prev.view.lat) > 0.012 ||
        Math.abs(state.view.lng - prev.view.lng) > 0.012 ||
        Math.abs(state.view.zoom - prev.view.zoom) > 0.4;
      if (moved) schedule();
    });
    const interval = window.setInterval(() => void refreshIncidents(), 50000);
    return () => {
      unsub();
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let timer = 0;
    const unsub = useNav.subscribe((state, prev) => {
      if (!state.fix || state.fix.source !== "gps") return;
      if (prev.fix && Math.abs(state.fix.lat - prev.fix.lat) < 0.0004 && Math.abs(state.fix.lng - prev.fix.lng) < 0.0004) {
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refreshRoad(), 1600);
    });
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    let timer = 0;
    let lastKey = "";
    const pull = () => {
      const state = useNav.getState();
      const here = state.fix ?? (state.view.zoom >= 10 ? { lat: state.view.lat, lng: state.view.lng } : null);
      if (!here) return;
      const key = `${here.lat.toFixed(2)},${here.lng.toFixed(2)}`;
      if (key === lastKey) return;
      lastKey = key;
      void readWeather({ data: { lat: here.lat, lng: here.lng } }).then((result) => {
        if (result.ok) useNav.getState().setWeather(result.weather);
      });
    };
    const unsub = useNav.subscribe((state, prev) => {
      const fixMoved = Boolean(
        state.fix &&
          (!prev.fix || Math.abs(state.fix.lat - prev.fix.lat) > 0.08 || Math.abs(state.fix.lng - prev.fix.lng) > 0.08),
      );
      const viewMoved = Math.abs(state.view.lat - prev.view.lat) > 0.2 || Math.abs(state.view.lng - prev.view.lng) > 0.2;
      if (!fixMoved && !viewMoved) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(pull, 800);
    });
    timer = window.setTimeout(pull, 1600);
    return () => {
      unsub();
      window.clearTimeout(timer);
    };
  }, []);
}
