
const STORAGE_KEY = "software-dashboard-layout";
const LAYOUT_VERSION = 1;

// Save the current FlexLayout model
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

// Retrieve the previously saved layout
export function loadLayout() {
  try {
    const savedData = localStorage.getItem(STORAGE_KEY);

    if (!savedData) return null;

    const parsedData = JSON.parse(savedData);

    // Check storage version
    if (parsedData.version !== LAYOUT_VERSION) {
      console.warn("Saved layout version is outdated.");
      return null;
    }

    // Basic structure validation
    if (
      !parsedData.layout ||
      typeof parsedData.layout !== "object" ||
      !parsedData.layout.global ||
      !parsedData.layout.layout
    ) {
      console.warn("Saved layout structure is invalid.");
      return null;
    }

    return parsedData.layout;
  } catch (error) {
    console.error("Failed to load dashboard layout:", error);
    return null;
  }
}

// Remove the saved layout
export function clearLayout() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("Failed to clear dashboard layout:", error);
  }
}
