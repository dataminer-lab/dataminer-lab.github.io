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
  if (!legend) {
    return;
  }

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

  function colorWithOpacity(hexColor, opacity) {
    const normalized = String(hexColor || "").replace("#", "");
    const value =
      normalized.length === 3
        ? normalized
            .split("")
            .map((character) => character + character)
            .join("")
        : normalized;

    if (!/^[0-9a-f]{6}$/i.test(value)) {
      return `rgba(170, 170, 170, ${opacity})`;
    }

    const red = parseInt(value.slice(0, 2), 16);
    const green = parseInt(value.slice(2, 4), 16);
    const blue = parseInt(value.slice(4, 6), 16);
    return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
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
    const height = compact ? 310 : 370;
    const margin = {
      top: 18,
      right: compact ? 12 : 24,
      bottom: 34,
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

    const gradientDefinitions = createSvgElement("defs");
    const streamGroup = createSvgElement("g", {
      "aria-hidden": "true"
    });

    const streamPaths = layers.map((layer, themeIndex) => {
      const gradientId = `theme-river-gradient-${themeIndex}`;
      const gradient = createSvgElement("linearGradient", {
        id: gradientId,
        x1: "0%",
        y1: "0%",
        x2: "0%",
        y2: "100%"
      });

      [
        ["0%", 0.72],
        ["48%", 0.94],
        ["100%", 0.72]
      ].forEach(([offset, opacity]) => {
        gradient.append(
          createSvgElement("stop", {
            offset,
            "stop-color": colorWithOpacity(
              themes[themeIndex].color,
              opacity
            )
          })
        );
      });

      gradientDefinitions.append(gradient);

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
        fill: `url(#${gradientId})`,
        d: createStreamPath(topPoints, bottomPoints)
      });

      streamGroup.append(path);
      return path;
    });

    svg.append(gradientDefinitions, streamGroup);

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
        y: 24,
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

    const labelGroup = createSvgElement("g", {
      class: "theme-river-labels",
      "aria-hidden": "true"
    });

    const labelCandidates = layers
      .map((layer, themeIndex) => {
        const values = themes[themeIndex].values.map(Number);

        const widestIndex = values.reduce(
          (bestIndex, value, index) =>
            value > values[bestIndex] ? index : bestIndex,
          0
        );

        if ((values[widestIndex] || 0) <= 0) {
          return null;
        }

        const band = layer[widestIndex];

        return {
          themeIndex,
          widestIndex,
          value: values[widestIndex],
          anchorX: xScale(widestIndex),
          anchorY: yScale((band.lower + band.upper) / 2),
          label:
            themes[themeIndex].shortLabel ||
            themes[themeIndex].label,
          color: themes[themeIndex].color
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.value - a.value)
      .slice(0, compact ? 6 : themes.length)
      .sort(
        (a, b) =>
          a.widestIndex - b.widestIndex ||
          a.anchorY - b.anchorY
      );

    const labelHeight = compact ? 16 : 18;
    const labelGap = 2;

    for (let start = 0; start < labelCandidates.length; ) {
      let end = start + 1;

      while (
        end < labelCandidates.length &&
        labelCandidates[end].widestIndex ===
          labelCandidates[start].widestIndex
      ) {
        end += 1;
      }

      const group = labelCandidates.slice(start, end);
      let nextY = plotTop + labelHeight / 2;

      group.forEach((label) => {
        label.labelY = Math.max(label.anchorY, nextY);
        nextY = label.labelY + labelHeight + labelGap;
      });

      const lowestY = plotBottom - labelHeight / 2;

      if (group[group.length - 1].labelY > lowestY) {
        const shift =
          group[group.length - 1].labelY - lowestY;

        group.forEach((label) => {
          label.labelY -= shift;
        });
      }

      const highestY = plotTop + labelHeight / 2;

      if (group[0].labelY < highestY) {
        const shift = highestY - group[0].labelY;

        group.forEach((label) => {
          label.labelY += shift;
        });
      }

      start = end;
    }

    labelCandidates.forEach((label) => {
      const fontSize = compact ? 9.5 : 10.5;
      const approximateWidth = Math.max(
        48,
        label.label.length * fontSize * 0.58 + 18
      );
      const labelWidth = Math.min(
        compact ? 120 : 190,
        approximateWidth
      );
      const labelX = Math.max(
        plotLeft + labelWidth / 2,
        Math.min(
          label.anchorX,
          plotRight - labelWidth / 2
        )
      );

      const leader = createSvgElement("line", {
        class: "theme-river-label-leader",
        x1: label.anchorX,
        y1: label.anchorY,
        x2: labelX,
        y2: label.labelY
      });

      const dot = createSvgElement("circle", {
        class: "theme-river-label-dot",
        cx: label.anchorX,
        cy: label.anchorY,
        r: 2.7,
        fill: label.color
      });

      const badge = createSvgElement("g", {
        class: "theme-river-label",
        transform:
          `translate(${labelX.toFixed(2)} ${label.labelY.toFixed(2)})`
      });

      const background = createSvgElement("rect", {
        x: (-labelWidth / 2).toFixed(2),
        y: (-labelHeight / 2).toFixed(2),
        width: labelWidth.toFixed(2),
        height: labelHeight,
        rx: labelHeight / 2
      });

      const text = createSvgElement("text", {
        x: 0,
        y: 0.5,
        "text-anchor": "middle",
        "dominant-baseline": "middle",
        "font-size": fontSize
      });

      text.textContent = label.label;
      badge.append(background, text);
      labelGroup.append(leader, dot, badge);
    });

    svg.append(labelGroup);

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
