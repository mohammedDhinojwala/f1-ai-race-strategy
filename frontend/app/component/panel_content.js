
"use client";

import TrackMapPanel from "./track_map_panel";

import TimingTowerPanel from "../features/timing_tower/timing_tower_panel";
import LapTimesPanel from "../features/lap_times/lap_times_panel";
import GapChartPanel from "../features/gap_chart/gap_chart_panel";
import SectorTimesPanel from "../features/sector_times/sector_times_panel";
import TyreDegradationPanel from "../features/tyre_degradation/tyre_degradation_panel";
import StintSummaryPanel from "../features/stint_summary/stinit_summary_panel";
import TyreStrategyPanel from "../features/tyre_strategy/tyre_strategy";
import WeatherPanel from "../features/weather/weather_panel";
import DirtyAirPanel from "../features/dirty_air/dirty_air_panel";
import UndercutWindowPanel from "../features/undercut/undercut_window_panel";

const PANEL_COMPONENTS = {
  track: TrackMapPanel,
  timing: TimingTowerPanel,
  laps: LapTimesPanel,
  sectors: SectorTimesPanel,
  gap: GapChartPanel,
  tyre: TyreDegradationPanel,
  stint: StintSummaryPanel,
  tyre_strategy: TyreStrategyPanel,
  weather: WeatherPanel,
  dirty_air: DirtyAirPanel,
  undercut: UndercutWindowPanel,
};

const PANEL_INFO = {
  track: "Track Map",
  timing: "Timing Tower",
  laps: "Lap Times",
  sectors: "Sector Times",
  gap: "Gap Chart",
  tyre: "Tyre Degradation",
  stint: "Stint Summary",
  tyre_strategy: "Tyre Strategy",
  weather: "Weather Forecast",
  dirty_air: "Dirty Air",
  undercut: "Undercut Window",
  comms: "Software Comms",
};

export default function PanelContent({ panelId }) {
  const PanelComponent = PANEL_COMPONENTS[panelId];

  return (
    <section
      className={`dashboard-panel dashboard-panel-${panelId} h-full min-h-0 min-w-0 w-full overflow-hidden bg-[#080808]`}
      data-panel={panelId}
    >
      {PanelComponent ? (
        <div className="dashboard-panel-body h-full min-h-0 min-w-0 w-full overflow-hidden">
          <PanelComponent />
        </div>
      ) : panelId === "comms" ? (
        <div className="flex h-full min-h-0 flex-col overflow-hidden px-3 py-2">
          <div className="mb-2 shrink-0 text-[10px] font-semibold tracking-wider text-gray-400">
            SOFTWARE COMMS
          </div>

          <div className="min-h-0 flex-1 overflow-auto text-[11px] text-gray-500">
            Race intelligence and strategy communication
          </div>
        </div>
      ) : (
        <div className="flex h-full items-center justify-center font-mono text-[10px] text-gray-600">
          PANEL NOT AVAILABLE
        </div>
      )}
    </section>
  );
}
