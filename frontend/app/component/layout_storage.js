
const STORAGE_KEY = "software-dashboard-layout";
const LAYOUT_VERSION = 2;

export function saveLayout(model) {
  try {
    if (!model) return false;

    const layoutData = {
      version: LAYOUT_VERSION,
      savedAt: new Date().toISOString(),
      layout: model.toJson(),
    };

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(layoutData)
    );

    return true;
  } catch (error) {
    console.error("Failed to save dashboard layout:", error);
    return false;
  }
}

export function loadLayout() {
  try {
    const savedData = localStorage.getItem(STORAGE_KEY);

    if (!savedData) return null;

    const parsedData = JSON.parse(savedData);

    if (parsedData.version !== LAYOUT_VERSION) {
      console.log("Old dashboard layout discarded.");
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    if (
      !parsedData.layout ||
      typeof parsedData.layout !== "object" ||
      !parsedData.layout.global ||
      !parsedData.layout.layout
    ) {
      console.warn("Saved dashboard layout is invalid.");
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }

    return parsedData.layout;
  } catch (error) {
    console.error("Failed to load dashboard layout:", error);
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function clearLayout() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("Failed to clear dashboard layout:", error);
  }
}
