
export const PR_CHART = {
  accent: "#B8F45A",
  accentSoft: "#89B94B",
  text: "#96A39A",
  textMuted: "#68776D",
  grid: "rgba(255,255,255,0.055)",
  tooltipBackground: "#1C2620",
  tooltipBorder: "rgba(255,255,255,0.12)",
};

export const PR_TOOLTIP_STYLE = {
  backgroundColor: PR_CHART.tooltipBackground,
  border: `1px solid ${PR_CHART.tooltipBorder}`,
  borderRadius: "12px",
  color: "#F5F7F5",
  boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
};

export const PR_AXIS_TICK = {
  fill: PR_CHART.textMuted,
  fontSize: 11,
};
