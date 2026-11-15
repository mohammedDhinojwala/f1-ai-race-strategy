
"use client";

import SoftwareHeader from "./software_header";
import { useMemo } from "react";
import { Layout, Model } from "flexlayout-react";
import "flexlayout-react/style/dark.css";   
import PanelContent from "./panel_content";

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
              {
                type: "tab",
                name: "Track Map",
                component: "track",
              },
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
                    name: "Lap Times",
                    component: "laps",
                  },
                ],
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
      {
        type: "row",
        weight: 30,
        children: [
          {
            type: "tabset",
            weight: 25,
            children: [
              {
                type: "tab",
                name: "Undercut Window",
                component: "undercut",
              },
            ],
          },
          {
            type: "tabset",
            weight: 35,
            children: [
              {
                type: "tab",
                name: "Tyre Degradation",
                component: "tyre",
              },
            ],
          },
          {
            type: "tabset",
            weight: 40,
            children: [
              {
                type: "tab",
                name: "Gap Chart",
                component: "gap",
              },
            ],
          },
        ],
      },
    ],
  },
};

export default function SoftwareConsole() {
  const model = useMemo(
    () => Model.fromJson(defaultLayout),
    []
  );

  const factory = (node) => {
    const panelId = node.getComponent();

    return <PanelContent panelId={panelId} />;
  };

return (
  <main className="h-[calc(100vh-48px)] w-full overflow-hidden bg-[#080808]">
  <div className="h-full w-full">
    <Layout
      model={model}
      factory={factory}
      realtimeResize={true}
    />
  </div>
</main>
);
}