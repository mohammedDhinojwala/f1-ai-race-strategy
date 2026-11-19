
"use client";

import { useEffect, useState } from "react";
import {
  Layout,
  Model,
  Actions,
  DockLocation,
} from "flexlayout-react";

import "flexlayout-react/style/dark.css";
import PanelContent from "./panel_content";
import {
  loadLayout,
  saveLayout,
  clearLayout,
} from "./layout_storage";

const defaultLayout = {
  global: {
    tabEnableClose: true,
    tabEnableRename: false,
    tabSetEnableMaximize: true,
    tabSetEnableDrop: true,
    tabSetMinWidth: 160,
    tabSetMinHeight: 120,
    splitterSize: 4,
  },
  borders: [],
  layout: {
    type: "row",
    weight: 100,
    children: [
      {
        type: "row",
        weight: 70,
        children: [
          {
            type: "tabset",
            weight: 62,
            children: [
              { type: "tab", name: "Track Map", component: "track" },
            ],
          },
          {
            type: "row",
            weight: 38,
            children: [
              {
                type: "tabset",
                weight: 50,
                children: [
                  { type: "tab", name: "Timing Tower", component: "timing" },
                ],
              },
              {
                type: "tabset",
                weight: 50,
                children: [
                  { type: "tab", name: "Lap Times", component: "laps" },
                ],
              },
            ],
          },
          {
            type: "tabset",
            weight: 25,
            children: [
              { type: "tab", name: "Software Comms", component: "comms" },
            ],
          },
        ],
      },
      {
        type: "row",
        weight: 30,
        children: [
          {
            type: "tabset",
            weight: 25,
            children: [
              { type: "tab", name: "Undercut Window", component: "undercut" },
            ],
          },
          {
            type: "tabset",
            weight: 35,
            children: [
              { type: "tab", name: "Tyre Degradation", component: "tyre" },
            ],
          },
          {
            type: "tabset",
            weight: 40,
            children: [
              { type: "tab", name: "Gap Chart", component: "gap" },
            ],
          },
        ],
      },
    ],
  },
};

function findFirstTabSet(node) {
  if (!node) return null;
  if (node.getType() === "tabset") return node;

  for (const child of node.getChildren()) {
    const result = findFirstTabSet(child);
    if (result) return result;
  }

  return null;
}

export default function SoftwareConsole() {
  const [model, setModel] = useState(() =>
    Model.fromJson(defaultLayout)
  );

  const [layoutKey, setLayoutKey] = useState(0);
  const [isReady, setIsReady] = useState(false);

  // saving layout model code . 
  const handleModelChange = (updatedModel) => {
  if (!isReady) return;

  const saved = saveLayout(updatedModel);

  if (saved) {
    console.log("Dashboard layout saved.");
  }
};

  // STAGE 2: Load the saved layout when the dashboard opens
  useEffect(() => {
    try {
      const savedLayout = loadLayout();

      if (savedLayout) {
        try {
          const restoredModel = Model.fromJson(savedLayout);
          setModel(restoredModel);

          console.log("Saved dashboard layout restored.");
        } catch (error) {
          console.error(
            "Saved layout could not be restored. Loading default layout.",
            error
          );

          clearLayout();
          setModel(Model.fromJson(defaultLayout));
        }
      } else {
        setModel(Model.fromJson(defaultLayout));
        console.log("No saved layout found. Loading default layout.");
      }
    } catch (error) {
      console.error("Layout initialization failed:", error);
      setModel(Model.fromJson(defaultLayout));
    } finally {
      setIsReady(true);
    }
  }, []);

  // Existing Reset and Add panel functionality
  useEffect(() => {
    function handleReset() {
      clearLayout();

      const freshModel = Model.fromJson(defaultLayout);

      setModel(freshModel);
      setLayoutKey((previous) => previous + 1);

      console.log("Dashboard reset to default layout.");
    }

    function handleAdd(event) {
      const panel = event.detail;

      if (!panel?.id || !panel?.name) return;

      const target =
        model.getActiveTabset() ||
        findFirstTabSet(model.getRoot());

      if (!target) {
        console.error("No tabset available.");
        return;
      }

      model.doAction(
        Actions.addNode(
          {
            type: "tab",
            name: panel.name,
            component: panel.id,
            enableClose: true,
          },
          target.getId(),
          DockLocation.CENTER,
          -1
        )
      );
    }

    window.addEventListener("software:reset-layout", handleReset);
    window.addEventListener("software:add-panel", handleAdd);

    return () => {
      window.removeEventListener("software:reset-layout", handleReset);
      window.removeEventListener("software:add-panel", handleAdd);
    };
  }, [model]);

  function factory(node) {
    return <PanelContent panelId={node.getComponent()} />;
  }

  return (
    <main className="h-full w-full overflow-hidden bg-[#080808]">
      {isReady && (
        <Layout
  key={layoutKey}
  model={model}
  factory={factory}
  realtimeResize={true}
  onModelChange={handleModelChange}
/>
      )}
    </main>
  );
}
