"use strict";

(() => {
  const chart = document.querySelector("#research-focus-chart");

  if (!chart) {
    return;
  }

  const tooltip = document.querySelector("#research-focus-tooltip");
  const legend = document.querySelector("#research-focus-legend");
  const svgNamespace = "http://www.w3.org/2000/svg";
  let chartData = null;
  let previousWidth = 0;
  let resizeFrame = 0;

  function createSvgElement(tag, attributes = {}) {
    const element = document.createElementNS(svgNamespace, tag);

    Object.entries(attributes).forEach(([name, value]) => {
      element.setAttribute(name, String(value));
    });

    return element;
  }

  function showError(message) {
    const status = document.createElement("p");
    status.className = "research-focus-status";
    status.textContent = message;
    chart.replaceChildren(status);
  }

  function renderLegend(themes) {
    legend.replaceChildren();

    themes.forEach((theme) => {
      const item = document.createElement("span");
      item.className = "research-focus-legend-item";

      const swatch = document.createElement("span");
      swatch.className = "research-focus-swatch";
      swatch.style.backgroundColor = theme.color;

      const label = document.createElement("span");
      label.textContent = theme.label;

      item.append(swatch, label);
      legend.append(item);
    });
  }

  function smoothPath(points) {
    if (points.length === 0) {
      return "";
    }

    let path = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;

    for (let index = 0; index < points.length - 1; index += 1) {
      const previous = points[Math.max(0, index - 1)];
      const current = points[index];
      const next = points[index + 1];
      const following = points[Math.min(points.length - 1, index + 2)];

      const controlOneX = current.x + (next.x - previous.x) / 6;
      const controlOneY = current.y + (next.y - previous.y) / 6;
      const controlTwoX = next.x - (following.x - current.x) / 6;
      const controlTwoY = next.y - (following.y - current.y) / 6;

      path +=
        ` C ${controlOneX.toFixed(2)} ${controlOneY.toFixed(2)}` +
        ` ${controlTwoX.toFixed(2)} ${controlTwoY.toFixed(2)}` +
        ` ${next.x.toFixed(2)} ${next.y.toFixed(2)}`;
    }

    return path;
  }

  function createStreamPath(topPoints, bottomPoints) {
    const top = smoothPath(topPoints);
    const bottom = smoothPath([...bottomPoints].reverse()).replace(/^M/, "L");
    return `${top} ${bottom} Z`;
  }

  function draw(data) {
    const years = data.years.map(Number);
    const themes = data.themes.filter(
      (theme) =>
        Array.isArray(theme.values) &&
        theme.values.length === years.length
    );

    if (years.length < 2 || themes.length === 0) {
      showError("The research landscape could not be displayed.");
      return;
    }

    const availableWidth = Math.max(chart.clientWidth, 320);

    if (Math.abs(availableWidth - previousWidth) < 8) {
      return;
    }

    previousWidth = availableWidth;

    const compact = availableWidth < 620;
    const width = availableWidth;
    const height = compact ? 310 : 380;
    const margin = {
      top: 24,
      right: compact ? 12 : 24,
      bottom: 44,
      left: compact ? 12 : 24
    };
    const plotLeft = margin.left;
    const plotRight = width - margin.right;
    const plotTop = margin.top;
    const plotBottom = height - margin.bottom;

    const totals = years.map((_, yearIndex) =>
      themes.reduce(
        (sum, theme) =>
          sum + Math.max(0, Number(theme.values[yearIndex]) || 0),
        0
      )
    );
    const maximumTotal = Math.max(...totals, 1);

    const layers = themes.map(() =>
      years.map(() => ({ lower: 0, upper: 0 }))
    );

    years.forEach((_, yearIndex) => {
      let cursor = -totals[yearIndex] / 2;

      themes.forEach((theme, themeIndex) => {
        const value = Math.max(
          0,
          Number(theme.values[yearIndex]) || 0
        );

        layers[themeIndex][yearIndex] = {
          lower: cursor,
          upper: cursor + value
        };

        cursor += value;
      });
    });

    const xScale = (index) =>
      plotLeft +
      (index / Math.max(1, years.length - 1)) *
        (plotRight - plotLeft);

    const yScale = (value) => {
      const ratio = (value + maximumTotal / 2) / maximumTotal;
      return plotBottom - ratio * (plotBottom - plotTop);
    };

    const svg = createSvgElement("svg", {
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-label":
        `Theme river showing research focus from ${years[0]} to ` +
        `${years[years.length - 1]}`
    });

    const streamGroup = createSvgElement("g", {
      "aria-hidden": "true"
    });

    const streamPaths = layers.map((layer, themeIndex) => {
      const topPoints = layer.map((point, yearIndex) => ({
        x: xScale(yearIndex),
        y: yScale(point.upper)
      }));

      const bottomPoints = layer.map((point, yearIndex) => ({
        x: xScale(yearIndex),
        y: yScale(point.lower)
      }));

      const path = createSvgElement("path", {
        class: "theme-river-stream",
        fill: themes[themeIndex].color,
        d: createStreamPath(topPoints, bottomPoints)
      });

      streamGroup.append(path);
      return path;
    });

    svg.append(streamGroup);

    const axisGroup = createSvgElement("g", {
      class: "theme-river-axis",
      transform: `translate(0 ${plotBottom})`
    });

    const axisLine = createSvgElement("line", {
      x1: plotLeft,
      x2: plotRight,
      y1: 0,
      y2: 0
    });

    axisGroup.append(axisLine);

    years.forEach((year, yearIndex) => {
      const x = xScale(yearIndex);

      const tick = createSvgElement("line", {
        x1: x,
        x2: x,
        y1: 0,
        y2: 7
      });

      const label = createSvgElement("text", {
        class: "theme-river-year-tick",
        x,
        y: 28,
        "text-anchor": "middle"
      });

      label.textContent = year;
      axisGroup.append(tick, label);
    });

    svg.append(axisGroup);

    const guide = createSvgElement("line", {
      class: "theme-river-guide",
      x1: plotLeft,
      x2: plotLeft,
      y1: plotTop,
      y2: plotBottom
    });

    svg.append(guide);

    function hideTooltip() {
      tooltip.hidden = true;
      guide.style.opacity = "0";

      streamPaths.forEach((path) => {
        path.style.opacity = "1";
      });
    }

    function updateTooltip(event) {
      const matrix = svg.getScreenCTM();

      if (!matrix) {
        return;
      }

      const screenPoint = svg.createSVGPoint();
      screenPoint.x = event.clientX;
      screenPoint.y = event.clientY;

      const localPoint = screenPoint.matrixTransform(matrix.inverse());

      if (
        localPoint.x < plotLeft ||
        localPoint.x > plotRight ||
        localPoint.y < plotTop ||
        localPoint.y > plotBottom
      ) {
        hideTooltip();
        return;
      }

      const normalizedX =
        (localPoint.x - plotLeft) /
        Math.max(1, plotRight - plotLeft);

      const yearIndex = Math.max(
        0,
        Math.min(
          years.length - 1,
          Math.round(normalizedX * (years.length - 1))
        )
      );

      let themeIndex = 0;
      let nearestDistance = Infinity;

      layers.forEach((layer, index) => {
        const point = layer[yearIndex];
        const centerY = yScale((point.lower + point.upper) / 2);
        const distance = Math.abs(centerY - localPoint.y);

        if (distance < nearestDistance) {
          nearestDistance = distance;
          themeIndex = index;
        }
      });

      const theme = themes[themeIndex];
      const year = years[yearIndex];
      const value = Math.max(
        0,
        Number(theme.values[yearIndex]) || 0
      );

      const guideX = xScale(yearIndex);

      guide.setAttribute("x1", guideX);
      guide.setAttribute("x2", guideX);
      guide.style.opacity = "1";

      streamPaths.forEach((path, index) => {
        path.style.opacity = index === themeIndex ? "1" : "0.24";
      });

      tooltip.replaceChildren();

      const title = document.createElement("strong");
      title.textContent = theme.label;

      const detail = document.createElement("span");
      detail.textContent = `${year} · Relative emphasis ${value}`;

      tooltip.append(title, detail);
      tooltip.hidden = false;

      const chartBox = chart.getBoundingClientRect();
      const left = event.clientX - chartBox.left + 14;
      const top = event.clientY - chartBox.top - 12;

      tooltip.style.left =
        `${Math.max(8, Math.min(left, chartBox.width - 230))}px`;

      tooltip.style.top = `${Math.max(8, top)}px`;
    }

    svg.addEventListener("pointermove", updateTooltip);
    svg.addEventListener("pointerleave", hideTooltip);

    chart.replaceChildren(svg);
    renderLegend(themes);
  }

  async function loadResearchFocus() {
    try {
      const response = await fetch(
        `./research-focus.json?v=${Date.now()}`,
        { cache: "no-store" }
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      chartData = await response.json();
      draw(chartData);

      const observer = new ResizeObserver(() => {
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => draw(chartData));
      });

      observer.observe(chart);
    } catch (error) {
      console.error("Failed to load research focus data:", error);
      showError("Research landscape data could not be loaded.");
    }
  }

  loadResearchFocus();
})();
