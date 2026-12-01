
"use client";

import { useSearchParams } from "next/navigation";
import { useRaceDataStore } from "./race_data_store";
import ReplayClockDriver from "./replay_clock_driver";
import { useEffect, useState } from "react";

import {
  Layout,
  Model,
  Actions,
  DockLocation,
} from "flexlayout-react";

import "flexlayout-react/style/dark.css";
import "./dashboard.css";

import PanelContent from "./panel_content";

import {
  loadLayout,
  saveLayout,
  clearLayout,
} from "./layout_storage";

// ==================================================
// DEFAULT DASHBOARD
//
// ROW 1: TIMING TOWER | TRACK MAP | SOFTWARE COMMS
// ROW 2: LAP/SECTOR | TYRE ANALYSIS | GAP/UNDERCUT | WEATHER
// ==================================================

const defaultLayout = {
  global: {
    rootOrientationVertical: true,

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
      // ============================================
      // ROW 1
      // ============================================

      {
        type: "row",
        weight: 65,

        children: [
          {
            type: "tabset",
            weight: 25,

            children: [
              {
                type: "tab",
                name: "Timing Tower",
                component: "timing",
              },
            ],
          },

          {
            type: "tabset",
            weight: 50,

            children: [
              {
                type: "tab",
                name: "Track Map",
                component: "track",
              },
            ],
          },

          {
            type: "tabset",
            weight: 25,

            children: [
              {
                type: "tab",
                name: "Software Comms",
                component: "comms",
              },
            ],
          },
        ],
      },

      // ============================================
      // ROW 2
      // ============================================

      {
        type: "row",
        weight: 35,

        children: [
          {
            type: "tabset",
            weight: 25,

            children: [
              {
                type: "tab",
                name: "Lap Times",
                component: "laps",
              },
              {
                type: "tab",
                name: "Sector Times",
                component: "sectors",
              },
            ],
          },

          {
            type: "tabset",
            weight: 25,

            children: [
              {
                type: "tab",
                name: "Tyre Degradation",
                component: "tyre",
              },
              {
                type: "tab",
                name: "Tyre Strategy",
                component: "tyre_strategy",
              },
              {
                type: "tab",
                name: "Stint Summary",
                component: "stint",
              },
            ],
          },

          {
            type: "tabset",
            weight: 25,

            children: [
              {
                type: "tab",
                name: "Gap Chart",
                component: "gap",
              },
              {
                type: "tab",
                name: "Undercut Window",
                component: "undercut",
              },
            ],
          },

          {
            type: "tabset",
            weight: 25,

            children: [
              {
                type: "tab",
                name: "Weather Forecast",
                component: "weather",
              },
              {
                type: "tab",
                name: "Dirty Air",
                component: "dirty_air",
              },
            ],
          },
        ],
      },
    ],
  },
};

// ==================================================
// FIND FIRST AVAILABLE TABSET
// ==================================================

function findFirstTabSet(node) {
  if (!node) return null;

  if (node.getType() === "tabset") {
    return node;
  }

  for (const child of node.getChildren()) {
    const result = findFirstTabSet(child);

    if (result) return result;
  }

  return null;
}

// ==================================================
// SOFTWARE CONSOLE
// ==================================================

export default function SoftwareConsole() {
  const searchParams = useSearchParams();

  const year = Number(searchParams.get("year"));
  const roundNumber = Number(searchParams.get("round"));

  const loadRaceData = useRaceDataStore(
    (state) => state.loadRaceData
  );

  const [model, setModel] = useState(() =>
    Model.fromJson(defaultLayout)
  );

  const [layoutKey, setLayoutKey] = useState(0);
  const [isReady, setIsReady] = useState(false);

  // ==================================================
  // SAVE LAYOUT
  // ==================================================

  const handleModelChange = (updatedModel) => {
    if (!isReady) return;

    saveLayout(updatedModel);
  };

  // ==================================================
  // LOAD RACE DATA
  // ==================================================

  useEffect(() => {
    if (
      !Number.isFinite(year) ||
      !Number.isFinite(roundNumber) ||
      year <= 0 ||
      roundNumber <= 0
    ) {
      return;
    }

    loadRaceData(year, roundNumber).catch((error) => {
      console.error(
        "Could not initialize central race data:",
        error
      );
    });
  }, [year, roundNumber, loadRaceData]);

  // ==================================================
  // RESTORE DASHBOARD LAYOUT
  // ==================================================

  useEffect(() => {
    try {
      const savedLayout = loadLayout();

      if (savedLayout) {
        setModel(Model.fromJson(savedLayout));
        console.log("Saved dashboard layout restored.");
      } else {
        setModel(Model.fromJson(defaultLayout));
        console.log("Default dashboard layout loaded.");
      }
    } catch (error) {
      console.error("Layout initialization failed:", error);

      clearLayout();
      setModel(Model.fromJson(defaultLayout));
    } finally {
      setIsReady(true);
    }
  }, []);

  // ==================================================
  // RESET AND ADD PANEL
  // ==================================================

  useEffect(() => {
    function handleReset() {
      clearLayout();

      setModel(Model.fromJson(defaultLayout));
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
            config: {},
          },
          target.getId(),
          DockLocation.RIGHT,
          -1,
          true
        )
      );
    }

    window.addEventListener(
      "software:reset-layout",
      handleReset
    );

    window.addEventListener(
      "software:add-panel",
      handleAdd
    );

    return () => {
      window.removeEventListener(
        "software:reset-layout",
        handleReset
      );

      window.removeEventListener(
        "software:add-panel",
        handleAdd
      );
    };
  }, [model]);

  // ==================================================
  // PANEL RENDERER
  // ==================================================

  function factory(node) {
    return (
      <PanelContent panelId={node.getComponent()} />
    );
  }

  // ==================================================
  // RENDER
  // ==================================================

  return (
    <main className="software-console h-full min-h-0 w-full overflow-hidden bg-[#080808]">
      <ReplayClockDriver />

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
