const TEAM_DATA_URL = "team_data.json";
const T_START = 0;
const T_END = 60;
const DT = 0.1;
const RANDOM_GROUP_SEARCH_ITERATIONS = 1000;
const DYNAMIC_RANDOM_GROUP_SEARCH_ITERATIONS = 120;
const INTERNAL_SENDER_LAMBDA = 1.5;
const DYNAMIC_SWAP_MAX_PASSES = 5;
const DEFAULT_GROUP_IMPULSE = {
  amplitude: 1.0,
  time: 10.0,
  width: 3.0,
  type: "gaussian",
};

const UI_SYMBOLS = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  delta: "δ",
  epsilon: "ε",
  eta: "η",
  productivity: "∫Σx dt",
  fairness: "min ∫xᵢ dt",
  stability: "|x_min|",
  negativePenalty: "P_neg",
  inequalityPenalty: "P_ineq",
  balancePenalty: "P_bal",
  omega: "ω",
  x0: "x₀",
  v0: "v₀",
};

const OPTIMIZATION_MODES = {
  blended: {
    label: "Gemittelte Balance",
    weights: { alpha: 0.93, beta: 0.87, gamma: 1.43, delta: 1.1, epsilon: 0.53, eta: 1.0 },
  },
  productivity: {
    label: "Produktivität",
    weights: { alpha: 1.5, beta: 0.3, gamma: 0.8, delta: 0.5, epsilon: 0.3, eta: 1.0 },
  },
  pedagogical: {
    label: "Pädagogische Balance",
    weights: { alpha: 1.0, beta: 0.8, gamma: 1.5, delta: 2.0, epsilon: 0.8, eta: 1.0 },
  },
  resonance: {
    label: "Binnenresonanz",
    weights: { alpha: 0.3, beta: 1.5, gamma: 2.0, delta: 0.8, epsilon: 0.5, eta: 1.0 },
  },
  dynamicGroupSimulation: {
    label: "Dynamische Gruppenoptimierung",
    weights: {
      productivity: 1.0,
      fairness: 1.0,
      stability: 0.6,
      negativePenalty: 1.2,
      inequalityPenalty: 0.8,
      balancePenalty: 0.8,
    },
  },
};

const state = {
  baseTeamData: null,
  rawTeamData: null,
  teamData: null,
  results: null,
  selectedPerson: null,
  currentTimeIndex: 0,
  impulses: [],
  exampleImpulses: [],
  isPlaying: false,
  animationTimer: null,
  groupCount: 3,
  optimizationMode: "blended",
  appliedGroupCount: 3,
  appliedOptimizationMode: "blended",
  groupAssignments: [],
  normalizationNotice: "",
  optimizationRevision: 0,
  optimizedGroupsCache: new Map(),
};

const timeSlider = document.getElementById("timeSlider");
const timeValue = document.getElementById("timeValue");
const tooltip = document.getElementById("tooltip");
const uploadStatus = document.getElementById("uploadStatus");
const simulationStatus = document.getElementById("simulationStatus");
const impulseSender = document.getElementById("impulseSender");
const impulseType = document.getElementById("impulseType");
const impulseLabel = document.getElementById("impulseLabel");
const impulseAmplitude = document.getElementById("impulseAmplitude");
const impulseTime = document.getElementById("impulseTime");
const impulseWidth = document.getElementById("impulseWidth");
const amplitudeValue = document.getElementById("amplitudeValue");
const impulseTimeValue = document.getElementById("impulseTimeValue");
const impulseWidthValue = document.getElementById("impulseWidthValue");
const playPauseBtn = document.getElementById("playPauseBtn");
const resetTimeBtn = document.getElementById("resetTimeBtn");
const groupCountInput = document.getElementById("groupCount");
const optimizationModeSelect = document.getElementById("optimizationMode");
const profilePersonSelect = document.getElementById("profilePersonSelect");
const optimizeGroupsBtn = document.getElementById("optimizeGroupsBtn");

document.addEventListener("DOMContentLoaded", async () => {
  try {
    const response = await fetch(TEAM_DATA_URL, { cache: "no-store" });
    state.baseTeamData = await response.json();
    validateTeamData(state.baseTeamData);
    applyWorkingTeamData(state.baseTeamData);
    state.exampleImpulses = normalizeEvents(state.baseTeamData.events, state.baseTeamData.persons);
    state.impulses = state.exampleImpulses.map(cloneImpulse);
    initializeUI();
    runSimulationAndRender("Beispielimpulse geladen und im Browser simuliert.");
  } catch (error) {
    if (uploadStatus) {
      uploadStatus.textContent =
        "Fehler beim Laden der Beispieldaten. Starte die Seite über einen lokalen Server.";
    }
    console.error(error);
  }
});

function initializeUI() {
  populatePersonSelects();
  populateProfileSelect();
  updateImpulseControlReadouts();
  impulseAmplitude.addEventListener("input", updateImpulseControlReadouts);
  impulseTime.addEventListener("input", updateImpulseControlReadouts);
  impulseWidth.addEventListener("input", updateImpulseControlReadouts);
  document.getElementById("addImpulseBtn").addEventListener("click", addImpulseFromForm);
  document.getElementById("runSimulationBtn").addEventListener("click", () => {
    runSimulationAndRender("Simulation im Browser neu berechnet.");
  });
  document.getElementById("resetImpulsesBtn").addEventListener("click", () => {
    state.impulses = [];
    renderImpulseTable();
    simulationStatus.textContent = "Alle Impulse wurden entfernt.";
  });
  document.getElementById("loadExampleImpulsesBtn").addEventListener("click", () => {
    state.impulses = state.exampleImpulses.map(cloneImpulse);
    renderImpulseTable();
    simulationStatus.textContent = "Beispielimpulse wurden wiederhergestellt.";
  });
  document.getElementById("loadDataBtn")?.addEventListener("click", handleUpload);
  document.getElementById("resetDataBtn")?.addEventListener("click", resetToSampleData);
  optimizeGroupsBtn.addEventListener("click", async () => {
    updateGroupCountFromInput();
    updateOptimizationMode();
    if (state.optimizationMode === "dynamicGroupSimulation") {
      showGroupOptimizationLoader("Berechne dynamische Gruppenzuordnung...");
      updateGroupOptimizationLoader(2, "Initialisiere Optimierung...");
      await yieldToBrowser();
    }
    try {
      applyGroupOptimizationSettings();
      if (state.appliedOptimizationMode === "dynamicGroupSimulation") {
        await renderGroupsAsync();
      } else {
        renderGroups();
      }
    } finally {
      hideGroupOptimizationLoader();
    }
  });
  timeSlider.addEventListener("input", handleSliderChange);
  playPauseBtn.addEventListener("click", togglePlayback);
  resetTimeBtn.addEventListener("click", () => {
    stopPlayback();
    setCurrentTimeIndex(0);
    simulationStatus.textContent = "Zeit auf den Simulationsbeginn zurückgesetzt.";
  });
  groupCountInput.addEventListener("change", () => {
    updateGroupCountFromInput();
    renderOptimizationInfo();
  });
  optimizationModeSelect.addEventListener("change", () => {
    updateOptimizationMode();
    renderOptimizationInfo();
  });
  profilePersonSelect.addEventListener("change", handleProfileSelectionChange);
  updateGroupCountFromInput();
  updateOptimizationMode();
  applyGroupOptimizationSettings(false);
  updatePlaybackButton();
}

function updateImpulseControlReadouts() {
  amplitudeValue.textContent = Number(impulseAmplitude.value).toFixed(2);
  impulseTimeValue.textContent = Number(impulseTime.value).toFixed(1);
  impulseWidthValue.textContent = Number(impulseWidth.value).toFixed(1);
}

function populatePersonSelects() {
  impulseSender.innerHTML = "";
  state.teamData.persons.forEach((person, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = person;
    impulseSender.appendChild(option);
  });
}

function populateProfileSelect() {
  profilePersonSelect.innerHTML = "";
  state.teamData.persons.forEach((person) => {
    const option = document.createElement("option");
    option.value = person;
    option.textContent = person;
    profilePersonSelect.appendChild(option);
  });
  profilePersonSelect.value = state.selectedPerson ?? state.teamData.persons[0] ?? "";
}

function applyWorkingTeamData(rawData) {
  state.rawTeamData = cloneTeamData(rawData);
  const { data, normalized, message } = maybeNormalizeTeamData(rawData);
  state.teamData = cloneTeamData(data);
  state.normalizationNotice = normalized ? message : "";
  state.groupCount = Math.min(state.groupCount, state.teamData.persons.length);
  state.appliedGroupCount = Math.min(state.appliedGroupCount, state.teamData.persons.length);
  invalidateOptimizedGroupsCache();
}

function cloneTeamData(data) {
  return {
    persons: [...data.persons],
    parameters: data.parameters.map((entry) => ({ ...entry })),
    K: data.K.map((row) => [...row]),
    events: (data.events || []).map((entry) => ({ ...entry })),
  };
}

function maybeNormalizeTeamData(data) {
  const cloned = cloneTeamData(data);
  const kValues = cloned.K.flat().filter((value, index) => !Number.isNaN(value));
  const x0Values = cloned.parameters.map((entry) => Number(entry.x0));
  const mValues = cloned.parameters.map((entry) => Number(entry.m));
  const dValues = cloned.parameters.map((entry) => Number(entry.d));
  const omegaValues = cloned.parameters.map((entry) => Number(entry.omega));
  const needsNormalization =
    kValues.some((value) => Math.abs(value) > 1.0001) ||
    x0Values.some((value) => Math.abs(value) > 1.0001) ||
    mValues.some((value) => value < 0.7 || value > 2.3) ||
    dValues.some((value) => value < 0.4 || value > 1.6) ||
    omegaValues.some((value) => value < 0.5 || value > 1.6);

  if (!needsNormalization) {
    return { data: cloned, normalized: false, message: "" };
  }

  cloned.parameters = cloned.parameters.map((entry) => ({
    ...entry,
    m: normalizeParameterValue(Number(entry.m), [0.7, 2.3]),
    d: normalizeParameterValue(Number(entry.d), [0.4, 1.6]),
    omega: normalizeParameterValue(Number(entry.omega), [0.5, 1.6]),
    x0: normalizeCenteredValue(Number(entry.x0)),
  }));
  cloned.K = cloned.K.map((row, rowIndex) =>
    row.map((value, columnIndex) => (rowIndex === columnIndex ? 0 : normalizeCenteredValue(Number(value)))),
  );

  return {
    data: cloned,
    normalized: true,
    message: "Rohdaten wurden auf Modellintervalle normiert.",
  };
}

function normalizeCenteredValue(value) {
  if (value >= 1 && value <= 9) {
    return (value - 5) / 4;
  }
  if (value >= -10 && value <= 10) {
    return value / 10;
  }
  const scale = Math.max(1, Math.abs(value));
  return value / scale;
}

function normalizeParameterValue(value, [minTarget, maxTarget]) {
  if (value >= 1 && value <= 9) {
    return minTarget + ((value - 1) / 8) * (maxTarget - minTarget);
  }
  if (value >= 0 && value <= 10) {
    return minTarget + (value / 10) * (maxTarget - minTarget);
  }
  const clamped = Math.max(0, Math.min(10, value));
  return minTarget + (clamped / 10) * (maxTarget - minTarget);
}

function normalizeEvents(events = [], persons) {
  return events.map((event, index) => {
    const senderIndex = event.senderIndex ?? persons.indexOf(event.sender);
    return {
      id: `${event.sender || persons[senderIndex]}-${index}-${event.time}`,
      senderIndex,
      senderName: persons[senderIndex],
      amplitude: Number(event.amplitude),
      time: Number(event.time),
      width: Number(event.width),
      type: event.type || "gaussian",
      label: event.label || "",
    };
  });
}

function cloneImpulse(impulse) {
  return { ...impulse };
}

function addImpulseFromForm() {
  const senderIndex = Number(impulseSender.value);
  const senderName = state.teamData.persons[senderIndex];
  const impulse = {
    id: `${senderName}-${Date.now()}`,
    senderIndex,
    senderName,
    amplitude: Number(impulseAmplitude.value),
    time: Number(impulseTime.value),
    width: Number(impulseWidth.value),
    type: impulseType.value,
    label: impulseLabel.value.trim() || "Benutzerimpuls",
  };
  state.impulses.push(impulse);
  impulseLabel.value = "";
  renderImpulseTable();
  simulationStatus.textContent = "Impuls hinzugefügt. Starte die Simulation, um die Wirkung zu sehen.";
}

function removeImpulse(impulseId) {
  state.impulses = state.impulses.filter((impulse) => impulse.id !== impulseId);
  renderImpulseTable();
  simulationStatus.textContent = "Impuls entfernt.";
}

function renderImpulseTable() {
  const tbody = document.getElementById("impulseTableBody");
  tbody.innerHTML = "";
  if (!state.impulses.length) {
    const row = document.createElement("tr");
    row.innerHTML =
      '<td colspan="7" class="muted">Noch keine aktiven Impulse. Füge einen Impuls hinzu oder lade Beispielimpulse.</td>';
    tbody.appendChild(row);
    return;
  }

  state.impulses
    .slice()
    .sort((a, b) => a.time - b.time)
    .forEach((impulse) => {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td>${impulse.senderName}</td>
        <td>${impulse.type}</td>
        <td>${impulse.amplitude.toFixed(2)}</td>
        <td>${impulse.time.toFixed(1)}</td>
        <td>${impulse.width.toFixed(1)}</td>
        <td>${impulse.label}</td>
        <td><button class="delete-btn" type="button" data-impulse-id="${impulse.id}">Löschen</button></td>
      `;
      tbody.appendChild(row);
    });

  tbody.querySelectorAll("[data-impulse-id]").forEach((button) => {
    button.addEventListener("click", () => removeImpulse(button.dataset.impulseId));
  });
}

function runSimulationAndRender(statusText) {
  stopPlayback();
  state.results = runSimulation();
  invalidateOptimizedGroupsCache();
  state.selectedPerson ||= state.results.persons[0];
  state.currentTimeIndex = 0;
  timeSlider.max = String(state.results.time.length - 1);
  timeSlider.value = String(state.currentTimeIndex);
  renderAll();
  simulationStatus.textContent = statusText;
  startPlayback();
}

function runSimulation() {
  const persons = [...state.teamData.persons];
  const parameters = state.teamData.parameters.map((entry) => ({ ...entry }));
  const K = state.teamData.K.map((row) => [...row]);
  const events = state.impulses.map(cloneImpulse);
  return simulateScenario(persons, parameters, K, events);
}

function simulateScenario(persons, parameters, K, events) {
  const params = parametersToArrays(parameters);
  const n = persons.length;
  const steps = Math.floor((T_END - T_START) / DT);
  const time = Array.from({ length: steps + 1 }, (_, index) => Number((T_START + index * DT).toFixed(6)));
  const xSeries = Array.from({ length: n }, () => Array(time.length).fill(0));
  const vSeries = Array.from({ length: n }, () => Array(time.length).fill(0));
  let stateVector = {
    x: [...params.x0],
    v: [...params.v0],
  };

  for (let i = 0; i < n; i += 1) {
    xSeries[i][0] = stateVector.x[i];
    vSeries[i][0] = stateVector.v[i];
  }

  for (let step = 0; step < steps; step += 1) {
    const t = time[step];
    stateVector = rk4Step(stateVector, t, DT, params, K, events);
    for (let i = 0; i < n; i += 1) {
      xSeries[i][step + 1] = stateVector.x[i];
      vSeries[i][step + 1] = stateVector.v[i];
    }
  }

  const outgoingAbs = computeColumnMetric(K, (value) => Math.abs(value));
  const incomingAbs = computeRowMetric(K, (value) => Math.abs(value));
  const outgoingNet = computeColumnMetric(K, (value) => value);
  const incomingNet = computeRowMetric(K, (value) => value);
  const teamTotal = time.map((_, index) => sum(xSeries.map((series) => series[index])));
  const teamEnergy = time.map((_, index) => sum(xSeries.map((series) => Math.abs(series[index]))));
  const oscillation = xSeries.map((series) => Math.max(...series) - Math.min(...series));
  const cumulativeSignedArea = computeCumulativeSignedArea(time, xSeries);
  const personSignedAreas = xSeries.map((series) => computeSeriesSignedArea(time, series));

  return {
    persons,
    parameters,
    K,
    events,
    time,
    x: xSeries,
    v: vSeries,
    outgoing_abs: outgoingAbs,
    incoming_abs: incomingAbs,
    outgoing_net: outgoingNet,
    incoming_net: incomingNet,
    team_total: teamTotal,
    team_energy: teamEnergy,
    oscillation,
    cumulative_signed_area: cumulativeSignedArea,
    total_signed_area: cumulativeSignedArea[cumulativeSignedArea.length - 1] ?? 0,
    person_signed_areas: personSignedAreas,
  };
}

function parametersToArrays(parameters) {
  return {
    m: parameters.map((entry) => Number(entry.m)),
    d: parameters.map((entry) => Number(entry.d)),
    omega: parameters.map((entry) => Number(entry.omega)),
    x0: parameters.map((entry) => Number(entry.x0)),
    v0: parameters.map((entry) => Number(entry.v0)),
  };
}

function computeImpulseVector(t, events, personCount) {
  const impulses = Array(personCount).fill(0);
  events.forEach((event) => {
    let contribution = 0;
    if (event.type === "rectangular") {
      contribution = Math.abs(t - event.time) <= event.width / 2 ? event.amplitude : 0;
    } else {
      const sigma = Math.max(event.width, 1e-6);
      contribution = event.amplitude * Math.exp(-((t - event.time) ** 2) / (2 * sigma ** 2));
    }
    impulses[event.senderIndex] += contribution;
  });
  return impulses;
}

function derivatives(currentState, t, params, K, events) {
  const impulseVector = computeImpulseVector(t, events, currentState.x.length);
  const socialForce = multiplyMatrixVector(K, impulseVector);
  const dx = [...currentState.v];
  const dv = currentState.x.map((xValue, index) => {
    const numerator =
      -params.d[index] * currentState.v[index] -
      params.omega[index] ** 2 * xValue +
      socialForce[index];
    return numerator / params.m[index];
  });
  return { x: dx, v: dv };
}

function rk4Step(currentState, t, dt, params, K, events) {
  const k1 = derivatives(currentState, t, params, K, events);
  const k2 = derivatives(addScaledState(currentState, k1, dt / 2), t + dt / 2, params, K, events);
  const k3 = derivatives(addScaledState(currentState, k2, dt / 2), t + dt / 2, params, K, events);
  const k4 = derivatives(addScaledState(currentState, k3, dt), t + dt, params, K, events);

  return {
    x: currentState.x.map(
      (value, index) =>
        value + (dt / 6) * (k1.x[index] + 2 * k2.x[index] + 2 * k3.x[index] + k4.x[index]),
    ),
    v: currentState.v.map(
      (value, index) =>
        value + (dt / 6) * (k1.v[index] + 2 * k2.v[index] + 2 * k3.v[index] + k4.v[index]),
    ),
  };
}

function addScaledState(baseState, deltaState, factor) {
  return {
    x: baseState.x.map((value, index) => value + factor * deltaState.x[index]),
    v: baseState.v.map((value, index) => value + factor * deltaState.v[index]),
  };
}

function multiplyMatrixVector(matrix, vector) {
  return matrix.map((row) => row.reduce((sumValue, entry, index) => sumValue + entry * vector[index], 0));
}

function renderAll() {
  validateSimulationResults(state.results);
  if (!state.results.persons.includes(state.selectedPerson)) {
    state.selectedPerson = state.results.persons[0];
  }
  renderEventList();
  renderImpulseTable();
  renderTimeSeries();
  renderTopImpulseCandidates();
  renderOptimizationInfo();
  renderImpulseTimeline();
  renderHeatmap();
  renderMetrics();
  renderGroups();
  renderProfile();
  updateTimeReadout();
  if (window.MathJax?.typesetPromise) {
    window.MathJax.typesetPromise();
  }
}

function renderEventList() {
  const eventList = document.getElementById("eventList");
  eventList.innerHTML = "";
  state.impulses.forEach((event) => {
    const pill = document.createElement("div");
    pill.className = "event-pill";
    const sign = event.amplitude >= 0 ? "+" : "";
    pill.textContent = `${event.senderName} @ t=${event.time.toFixed(1)}: ${sign}${event.amplitude.toFixed(2)}`;
    eventList.appendChild(pill);
  });
  if (!state.impulses.length) {
    const pill = document.createElement("div");
    pill.className = "event-pill";
    pill.textContent = "Keine aktiven Impulse";
    eventList.appendChild(pill);
  }
}

function renderTimeSeries() {
  const visibleTime = state.results.time.slice(0, state.currentTimeIndex + 1);
  const currentSignedArea = state.results.cumulative_signed_area[state.currentTimeIndex] ?? 0;
  const traces = state.results.persons.map((person, index) => ({
    x: visibleTime,
    y: state.results.x[index].slice(0, state.currentTimeIndex + 1),
    type: "scatter",
    mode: "lines",
    name: person,
    line: { width: 2 },
  }));

  Plotly.react(
    "timeseriesChart",
    traces,
    {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      margin: { t: 20, r: 16, b: 52, l: 56 },
      xaxis: { title: "Zeit", gridcolor: "rgba(31,41,51,0.08)", range: [T_START, T_END] },
      yaxis: {
        title: "Motivationale Ergebniswirkung xᵢ(t)",
        zeroline: true,
        zerolinecolor: "#b42318",
      },
      legend: { orientation: "h", y: -0.2 },
      shapes: [
        {
          type: "line",
          x0: state.results.time[state.currentTimeIndex],
          x1: state.results.time[state.currentTimeIndex],
          y0: 0,
          y1: 1,
          yref: "paper",
          line: { color: "#c07831", width: 2, dash: "dot" },
        },
      ],
      annotations: [
        {
          x: 0.99,
          y: 1.12,
          xref: "paper",
          yref: "paper",
          xanchor: "right",
          yanchor: "top",
          align: "right",
          showarrow: false,
          bgcolor: "rgba(255, 253, 248, 0.92)",
          bordercolor: "rgba(31, 41, 51, 0.12)",
          borderwidth: 1,
          borderpad: 8,
          font: { family: "Space Grotesk, sans-serif", size: 12, color: "#1f2933" },
          text: `Ergebnissumme<br>∫Σxᵢ(t)dt = ${currentSignedArea.toFixed(3)}`,
        },
      ],
    },
    { responsive: true, displayModeBar: false },
  );
}

function renderTopImpulseCandidates() {
  const container = document.getElementById("topImpulseCandidates");
  const ranking = computeTopImpulseCandidates();
  container.innerHTML = `
    <div class="section-head compact-head">
      <h3>Beste Impulsgeber bei t=10</h3>
      <p class="muted">Jede Person wird einzeln getestet: genau ein Impuls mit A=1 und sigma=3 bei t=10.</p>
    </div>
    <div class="candidate-grid">
      ${ranking
        .map(
          (entry, index) => `
            <div class="candidate-card">
              <span>Platz ${index + 1}</span>
              <strong>${entry.person}</strong>
              <div>Ergebnissumme bei Einzelimpuls: ${entry.totalSignedArea.toFixed(3)}</div>
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}

function computeTopImpulseCandidates() {
  const persons = [...state.teamData.persons];
  const parameters = state.teamData.parameters.map((entry) => ({ ...entry }));
  const K = state.teamData.K.map((row) => [...row]);

  return persons
    .map((person, senderIndex) => {
      const testEvent = {
        id: `candidate-${person}`,
        senderIndex,
        senderName: person,
        amplitude: 1,
        time: 10,
        width: 3,
        type: "gaussian",
        label: "Kandidatenimpuls",
      };
      const result = simulateScenario(persons, parameters, K, [testEvent]);
      return {
        person,
        totalSignedArea: result.total_signed_area,
      };
    })
    .sort((left, right) => right.totalSignedArea - left.totalSignedArea)
    .slice(0, 3);
}

function renderImpulseTimeline() {
  const positive = state.impulses.filter((event) => event.amplitude >= 0);
  const negative = state.impulses.filter((event) => event.amplitude < 0);
  const traces = [];

  if (positive.length) {
    traces.push({
      x: positive.map((event) => event.time),
      y: positive.map((event) => event.senderName),
      text: positive.map((event) => `${event.label} (${event.type})`),
      mode: "markers",
      type: "scatter",
      name: "Positive Impulse",
      marker: {
        size: positive.map((event) => 10 + Math.abs(event.amplitude) * 8),
        color: "#0f766e",
      },
      hovertemplate: "%{y}<br>t=%{x:.1f}<br>%{text}<extra></extra>",
    });
  }

  if (negative.length) {
    traces.push({
      x: negative.map((event) => event.time),
      y: negative.map((event) => event.senderName),
      text: negative.map((event) => `${event.label} (${event.type})`),
      mode: "markers",
      type: "scatter",
      name: "Negative Impulse",
      marker: {
        size: negative.map((event) => 10 + Math.abs(event.amplitude) * 8),
        color: "#b42318",
      },
      hovertemplate: "%{y}<br>t=%{x:.1f}<br>%{text}<extra></extra>",
    });
  }

  Plotly.react(
    "impulseTimelineChart",
    traces,
    {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      margin: { t: 20, r: 16, b: 48, l: 56 },
      xaxis: { title: "Zeitpunkt", range: [0, 60], gridcolor: "rgba(31,41,51,0.08)" },
      yaxis: { title: "Sender-Person", categoryorder: "array", categoryarray: state.results.persons },
      shapes: [
        {
          type: "line",
          x0: state.results.time[state.currentTimeIndex],
          x1: state.results.time[state.currentTimeIndex],
          y0: 0,
          y1: 1,
          yref: "paper",
          line: { color: "#c07831", width: 2, dash: "dot" },
        },
      ],
      annotations:
        traces.length === 0
          ? [
              {
                x: 30,
                y: 0.5,
                xref: "x",
                yref: "paper",
                text: "Keine aktiven Impulse",
                showarrow: false,
                font: { color: "#556170" },
              },
            ]
          : [],
    },
    { responsive: true, displayModeBar: false },
  );
}

function renderHeatmap() {
  const heatmapMatrix = state.rawTeamData?.K ?? state.results.K;
  const heatmapPersons = state.rawTeamData?.persons ?? state.results.persons;
  const maxAbs = Math.max(1, ...heatmapMatrix.flat().map((value) => Math.abs(value)));
  Plotly.newPlot(
    "heatmapChart",
    [
      {
        z: heatmapMatrix,
        x: heatmapPersons,
        y: heatmapPersons,
        type: "heatmap",
        colorscale: "RdBu",
        reversescale: true,
        zmin: -maxAbs,
        zmax: maxAbs,
        hovertemplate: "Empfänger %{y}<br>Sender %{x}<br>K=%{z:.2f}<extra></extra>",
      },
    ],
    {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      margin: { t: 20, r: 16, b: 48, l: 72 },
      xaxis: { title: "Sender j" },
      yaxis: { title: "Empfänger i" },
    },
    { responsive: true, displayModeBar: false },
  );
}

function renderMetrics() {
  renderBarChart("outgoingAbsChart", state.results.outgoing_abs, "Ausgehende absolute Resonanzwirkung Cⱼ", "#0f766e");
  renderBarChart("incomingAbsChart", state.results.incoming_abs, "Eingehende absolute Empfänglichkeit Eᵢ", "#2563eb");
  renderBarChart("outgoingNetChart", state.results.outgoing_net, "Ausgehende Netto-Wirkung Nⱼ", "#c07831");
  renderBarChart("incomingNetChart", state.results.incoming_net, "Eingehende Netto-Empfänglichkeit Mᵢ", "#7c3aed");
}

function renderBarChart(elementId, values, title, color) {
  Plotly.newPlot(
    elementId,
    [
      {
        x: state.results.persons,
        y: values,
        type: "bar",
        marker: { color },
        hovertemplate: "%{x}: %{y:.2f}<extra></extra>",
      },
    ],
    {
      title: { text: title, font: { family: "Space Grotesk, sans-serif", size: 16 } },
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      margin: { t: 56, r: 16, b: 48, l: 52 },
      yaxis: { gridcolor: "rgba(31,41,51,0.08)" },
    },
    { responsive: true, displayModeBar: false },
  );
}

function renderGroups() {
  const optimized = getOrComputeOptimizedGroups();
  state.groupAssignments = optimized.groups;
  renderGroupChart(optimized.groups, optimized);
  renderGroupSummary(optimized);
  renderOptimizationInfo();
}

async function renderGroupsAsync() {
  const optimized = await getOrComputeOptimizedGroupsAsync();
  state.groupAssignments = optimized.groups;
  renderGroupChart(optimized.groups, optimized);
  renderGroupSummary(optimized);
  renderOptimizationInfo();
}

function getOptimizationCacheKey() {
  const requestedCount = Math.max(1, Math.min(state.appliedGroupCount, state.results.persons.length));
  return `${state.optimizationRevision}:${state.appliedOptimizationMode}:${requestedCount}`;
}

function getOrComputeOptimizedGroups() {
  const cacheKey = getOptimizationCacheKey();
  if (state.optimizedGroupsCache.has(cacheKey)) {
    return state.optimizedGroupsCache.get(cacheKey);
  }
  const optimized = buildOptimizedGroupViewModel(
    optimizeGroupsBalanced(state.results, state.results.K, requestedGroupCount(), state.appliedOptimizationMode),
  );
  state.optimizedGroupsCache.set(cacheKey, optimized);
  return optimized;
}

async function getOrComputeOptimizedGroupsAsync() {
  const cacheKey = getOptimizationCacheKey();
  if (state.optimizedGroupsCache.has(cacheKey)) {
    return state.optimizedGroupsCache.get(cacheKey);
  }
  const optimized = buildOptimizedGroupViewModel(
    await optimizeGroupsBalancedAsync(
      state.results,
      state.results.K,
      requestedGroupCount(),
      state.appliedOptimizationMode,
      updateGroupOptimizationLoader,
    ),
  );
  state.optimizedGroupsCache.set(cacheKey, optimized);
  return optimized;
}

function requestedGroupCount() {
  return Math.max(1, Math.min(state.appliedGroupCount, state.results.persons.length));
}

function buildOptimizedGroupViewModel(optimized) {
  const groups = optimized.groups.map((groupIndices, index) => {
    const evaluation = optimized.evaluation.groupEvaluations[index];
    const memberNames = groupIndices.map((memberIndex) => state.results.persons[memberIndex]);
    const memberAreas = groupIndices.map((memberIndex) => state.results.person_signed_areas[memberIndex]);
    const currentTotal = groupIndices.reduce((sumValue, memberIndex) => sumValue + currentValueFor(memberIndex), 0);
    const bestSender =
      state.appliedOptimizationMode === "dynamicGroupSimulation"
        ? buildDynamicBestSenderSummary(evaluation)
        : findBestInternalSender(groupIndices, state.results.K, INTERNAL_SENDER_LAMBDA);
    return {
      id: `Gruppe ${index + 1}`,
      groupIndices,
      memberNames,
      memberCount: groupIndices.length,
      score: evaluation.score,
      avgOutcome: evaluation.avgOutcome,
      outcomeSum: evaluation.outcomeSum,
      positiveInternal: evaluation.positiveInternal,
      negativeInternal: evaluation.negativeInternal,
      negativePersonPenalty: evaluation.negativePersonPenalty,
      inequalityPenalty: evaluation.inequalityPenalty,
      memberAreas: evaluation.memberAreas || memberAreas,
      meanCurrentX: groupIndices.length ? currentTotal / groupIndices.length : 0,
      bestSender,
      dynamicMetrics: evaluation.bestSimulation
        ? {
            totalIntegral: evaluation.bestSimulation.totalIntegral,
            minIntegral: evaluation.bestSimulation.minIntegral,
            varianceIntegral: evaluation.bestSimulation.varianceIntegral,
            negativeIntegralPenalty: evaluation.bestSimulation.negativeIntegralPenalty,
            peakNegative: evaluation.bestSimulation.peakNegative,
          }
        : null,
      senderCandidates: evaluation.senderCandidates || [],
    };
  });
  return {
    ...optimized,
    groups,
  };
}

function renderGroupChart(groups, optimized) {
  const maxScore = Math.max(1, ...groups.map((group) => Math.abs(group.score)));
  const maxCurrentMean = Math.max(1, ...groups.map((group) => Math.abs(group.avgOutcome)));
  const selectedGroupId =
    groups.find((group) => group.memberNames.includes(state.selectedPerson))?.id ?? null;
  const trace = {
    x: groups.map((group) => group.score),
    y: groups.map((group) => group.avgOutcome),
    text: groups.map((group) => group.id),
    customdata: groups.map((group) => group.id),
    mode: "markers+text",
    type: "scatter",
    textposition: "top center",
    textfont: { family: "Space Grotesk, sans-serif", size: 12 },
    marker: {
      size: groups.map((group) => 18 + group.memberCount * 4),
      color: groups.map((group) => group.positiveInternal - group.negativeInternal),
      colorscale: [
        [0, "#b42318"],
        [0.5, "#d9dee5"],
        [1, "#0f766e"],
      ],
      line: {
        color: groups.map((group) => (group.id === selectedGroupId ? "#1f2933" : "#fffdf8")),
        width: groups.map((group) => (group.id === selectedGroupId ? 4 : 2)),
      },
      colorbar: { title: "Binnenresonanzsaldo" },
    },
    hovertemplate: "%{text}<extra></extra>",
  };

  Plotly.react(
    "groupChart",
    [trace],
    {
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      margin: { t: 28, r: 16, b: 56, l: 64 },
      xaxis: {
        title: "Gruppenscore",
        range: [-maxScore * 1.15, maxScore * 1.15],
        zeroline: true,
        zerolinecolor: "#b42318",
        gridcolor: "rgba(31,41,51,0.08)",
      },
      yaxis: {
        title: "Durchschnittliche Ergebniswirkung",
        range: [-maxCurrentMean * 1.15, maxCurrentMean * 1.15],
        zeroline: true,
        zerolinecolor: "rgba(31,41,51,0.18)",
        gridcolor: "rgba(31,41,51,0.08)",
      },
      annotations: [
        {
          x: 0.99,
          y: 1.12,
          xref: "paper",
          yref: "paper",
          xanchor: "right",
          yanchor: "top",
          align: "right",
          showarrow: false,
          bgcolor: "rgba(255, 253, 248, 0.92)",
          bordercolor: "rgba(31, 41, 51, 0.12)",
          borderwidth: 1,
          borderpad: 8,
          font: { family: "Space Grotesk, sans-serif", size: 12, color: "#1f2933" },
          text: `Partitionsscore<br>${optimized.evaluation.totalScore.toFixed(3)}<br>Modus: ${
            OPTIMIZATION_MODES[optimized.mode].label
          }`,
        },
      ],
    },
    { responsive: true, displayModeBar: false },
  );

  const chart = document.getElementById("groupChart");
  chart.removeAllListeners?.("plotly_click");
  chart.on("plotly_click", (event) => {
    const groupId = event.points?.[0]?.customdata;
    const selectedGroup = groups.find((group) => group.id === groupId);
    if (!selectedGroup?.memberNames.length) {
      return;
    }
    state.selectedPerson = selectedGroup.memberNames[0];
    syncProfileSelection();
    renderProfile();
  });
}

function renderGroupSummary(optimized) {
  const summary = document.getElementById("groupSummary");
  const { groups, evaluation, mode } = optimized;
  const isDynamicMode = mode === "dynamicGroupSimulation";
  summary.innerHTML = `
    <div class="group-summary-card">
      <strong>Optimierte Gruppen</strong>
      <div>Modus: ${OPTIMIZATION_MODES[mode].label}</div>
      <div>Partitionsscore: ${evaluation.totalScore.toFixed(3)}</div>
      <div>Gruppengrößen-Strafe: ${evaluation.sizePenalty.toFixed(3)}</div>
    </div>
    ${groups
      .map(
        (group) => `
          <div class="group-summary-card">
            <strong>${group.id}</strong>
            <div>Mitglieder: ${group.memberNames.join(", ")}</div>
            <div>Gruppenscore: ${group.score.toFixed(3)}</div>
            <div>Durchschnittliche Ergebniswirkung: ${group.avgOutcome.toFixed(3)}</div>
            <div>Positive Binnenresonanz: ${group.positiveInternal.toFixed(3)}</div>
            <div>Gegenresonanz: ${group.negativeInternal.toFixed(3)}</div>
            <div>Negative Einzelwirkung: ${group.negativePersonPenalty.toFixed(3)}</div>
            <div>Ungleichheit: ${group.inequalityPenalty.toFixed(3)}</div>
            <div>Bester interner Impulsgeber: ${group.bestSender.senderName}</div>
            <div>Impulsgeber-Score: ${group.bestSender.score.toFixed(3)}</div>
            ${
              isDynamicMode && group.dynamicMetrics
                ? `
                  <div>Dynamischer Score: ${group.score.toFixed(3)}</div>
                  <div>Gesamtwirkung: ${group.dynamicMetrics.totalIntegral.toFixed(3)}</div>
                  <div>Schwächste Einzelwirkung: ${group.dynamicMetrics.minIntegral.toFixed(3)}</div>
                  <div>Ungleichheit: ${group.dynamicMetrics.varianceIntegral.toFixed(3)}</div>
                  <div>Negative Wirkung: ${group.dynamicMetrics.negativeIntegralPenalty.toFixed(3)}</div>
                  <div>Binnenresonanz +: ${group.positiveInternal.toFixed(3)}</div>
                  <div>Binnenresonanz -: ${group.negativeInternal.toFixed(3)}</div>
                  <details class="sender-candidates">
                    <summary>Getestete Impulsgeber</summary>
                    <div class="sender-candidate-list">
                      ${group.senderCandidates
                        .map(
                          (candidate) => `
                            <div>${candidate.senderName}: Score ${candidate.score.toFixed(3)}</div>
                          `,
                        )
                        .join("")}
                    </div>
                  </details>
                `
                : `
                  <div>Positive Reichweite: ${group.bestSender.positiveReach.toFixed(3)}</div>
                  <div>Negative Reichweite: ${group.bestSender.negativeReach.toFixed(3)}</div>
                `
            }
          </div>
        `,
      )
      .join("")}
  `;
}

function renderOptimizationInfo() {
  const weights = OPTIMIZATION_MODES[state.optimizationMode].weights;
  const container = document.getElementById("optimizationWeights");
  const normalizationStatus = document.getElementById("normalizationStatus");
  const groupOptimizationStatus = document.getElementById("groupOptimizationStatus");
  container.innerHTML = Object.entries(weights)
    .map(
      ([label, value]) => `
        <div class="weight-chip"><strong>${formatUiSymbol(label)}</strong><span>${Number(value).toFixed(1)}</span></div>
      `,
    )
    .join("");
  normalizationStatus.textContent = state.normalizationNotice;
  if (groupOptimizationStatus) {
    const hasPendingChanges =
      state.groupCount !== state.appliedGroupCount || state.optimizationMode !== state.appliedOptimizationMode;
    groupOptimizationStatus.textContent = hasPendingChanges
      ? "Neue Gruppeneinstellungen gewählt. Klicke auf „Gruppen neu berechnen“, um sie anzuwenden."
      : `Aktive Gruppenoptimierung: ${OPTIMIZATION_MODES[state.appliedOptimizationMode].label} mit ${state.appliedGroupCount} Gruppen.`;
  }
}

function showGroupOptimizationLoader(labelText) {
  const loader = document.getElementById("groupOptimizationLoader");
  const label = document.getElementById("groupOptimizationLoaderLabel");
  const percent = document.getElementById("groupOptimizationLoaderPercent");
  const fill = loader?.querySelector(".group-loader-fill");
  if (!loader || !label || !percent || !fill) {
    return;
  }
  label.textContent = labelText;
  percent.textContent = "0%";
  fill.style.width = "0%";
  loader.hidden = false;
  optimizeGroupsBtn.disabled = true;
}

function updateGroupOptimizationLoader(progress, labelText) {
  const loader = document.getElementById("groupOptimizationLoader");
  const label = document.getElementById("groupOptimizationLoaderLabel");
  const percent = document.getElementById("groupOptimizationLoaderPercent");
  const fill = loader?.querySelector(".group-loader-fill");
  if (!loader || !label || !percent || !fill) {
    return;
  }
  const normalizedProgress = Math.max(0, Math.min(100, Number(progress) || 0));
  if (labelText) {
    label.textContent = labelText;
  }
  percent.textContent = `${Math.round(normalizedProgress)}%`;
  fill.style.width = `${normalizedProgress}%`;
}

function hideGroupOptimizationLoader() {
  const loader = document.getElementById("groupOptimizationLoader");
  if (loader) {
    loader.hidden = true;
  }
  optimizeGroupsBtn.disabled = false;
}

function yieldToBrowser() {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

function renderProfile() {
  const panel = document.getElementById("profilePanel");
  const rawPersons = state.rawTeamData?.persons ?? state.results.persons;
  const selectedPerson = rawPersons.includes(state.selectedPerson) ? state.selectedPerson : rawPersons[0];
  state.selectedPerson = selectedPerson;
  syncProfileSelection();

  const personIndex = rawPersons.indexOf(selectedPerson);
  const rawParameter = state.rawTeamData?.parameters?.[personIndex] ?? state.results.parameters[personIndex];
  const profileText = buildPersonProfileText(personIndex, rawParameter);

  panel.innerHTML = `
    <div class="profile-headline">
      <h3>${selectedPerson}</h3>
    </div>
    <div class="profile-grid">
      ${profileMetric("m", rawParameter.m)}
      ${profileMetric("d", rawParameter.d)}
      ${profileMetric("omega", rawParameter.omega)}
      ${profileMetric("x0", rawParameter.x0)}
    </div>
    <div class="profile-text-card">
      <p>${profileText}</p>
    </div>
  `;
}

function profileMetric(label, value) {
  return `<div class="profile-metric"><span>${formatUiSymbol(label)}</span><strong>${Number(value).toFixed(2)}</strong></div>`;
}

function formatUiSymbol(label) {
  return UI_SYMBOLS[label] || label;
}

function buildPersonProfileText(personIndex, rawParameter) {
  const persons = state.rawTeamData?.persons ?? state.results.persons;
  const matrix = state.rawTeamData?.K ?? state.results.K;
  const name = persons[personIndex];
  const incomingValues = matrix[personIndex].filter((_, index) => index !== personIndex);
  const outgoingValues = matrix.map((row) => row[personIndex]).filter((_, index) => index !== personIndex);
  const outgoingAbs = sum(outgoingValues.map((value) => Math.abs(value)));
  const incomingAbs = sum(incomingValues.map((value) => Math.abs(value)));
  const outgoingNet = sum(outgoingValues);
  const incomingNet = sum(incomingValues);
  const strongestOutgoing = strongestRawCoupling(personIndex, "outgoing");
  const strongestIncoming = strongestRawCoupling(personIndex, "incoming");

  const temperament =
    rawParameter.x0 >= 6
      ? "mit viel Anfangsenergie startet"
      : rawParameter.x0 <= 0
        ? "mit einem eher schweren oder gebremsten Start beginnt"
        : "mit einem eher ruhigen Start beginnt";

  const inertiaText =
    rawParameter.m >= 7
      ? "eher langsam auf Veränderungen reagiert"
      : rawParameter.m <= 4
        ? "schnell auf neue Impulse reagiert"
        : "weder besonders schnell noch besonders langsam reagiert";

  const dampingText =
    rawParameter.d >= 7
      ? "Spannungen eher abbremst"
      : rawParameter.d <= 3
        ? "Dynamik leicht weiterträgt"
        : "Dynamik in einem mittleren Maß ausgleicht";

  const resonanceText =
    outgoingNet >= 4
      ? "im Beziehungsgefüge überwiegend positive Wirkung nach außen hat"
      : outgoingNet <= -1
        ? "im Beziehungsgefüge nach außen auch spürbar belastend wirken kann"
        : "im Beziehungsgefüge nach außen eher gemischt wirkt";

  const influenceText =
    outgoingNet >= 0
      ? `auf andere eher positiv wirkt, besonders auf ${strongestOutgoing.name} (${formatSigned(strongestOutgoing.value)})`
      : `auf andere auch belastend wirken kann, am stärksten auf ${strongestOutgoing.name} (${formatSigned(strongestOutgoing.value)})`;

  const receptivityText =
    incomingNet >= 0
      ? `Impulse aus dem Team eher unterstützend aufnimmt, besonders von ${strongestIncoming.name} (${formatSigned(strongestIncoming.value)})`
      : `Impulse aus dem Team eher schwierig aufnimmt, besonders von ${strongestIncoming.name} (${formatSigned(strongestIncoming.value)})`;

  const balanceText =
    outgoingAbs > incomingAbs
      ? "die Person das Team stärker prägt als umgekehrt"
      : outgoingAbs < incomingAbs
        ? "die Person stärker vom Team beeinflusst wird als sie es selbst prägt"
        : "Einfluss und Empfänglichkeit ungefähr gleich stark sind";

  return `${name} ist eine Person, die ${temperament}, ${inertiaText} und ${dampingText}. Insgesamt zeigt sich, dass ${name} ${resonanceText}, wobei ${balanceText}. Außerdem wird deutlich, dass ${name} ${influenceText} und ${receptivityText}.`;
}

function strongestRawCoupling(personIndex, direction) {
  const persons = state.rawTeamData?.persons ?? state.results.persons;
  const matrix = state.rawTeamData?.K ?? state.results.K;
  const entries = persons
    .map((name, otherIndex) => {
      const value =
        direction === "outgoing"
          ? matrix[otherIndex][personIndex]
          : matrix[personIndex][otherIndex];
      return { name, value };
    })
    .filter((entry) => entry.name !== persons[personIndex])
    .sort((left, right) => Math.abs(right.value) - Math.abs(left.value));
  return entries[0] ?? { name: "niemandem", value: 0 };
}

function formatSigned(value) {
  const numeric = Number(value) || 0;
  return `${numeric >= 0 ? "+" : ""}${numeric.toFixed(2)}`;
}

function syncProfileSelection() {
  if (profilePersonSelect) {
    profilePersonSelect.value = state.selectedPerson ?? "";
  }
}

function handleProfileSelectionChange(event) {
  state.selectedPerson = event.target.value;
  const optimized = state.optimizedGroupsCache.get(getOptimizationCacheKey());
  if (optimized) {
    renderGroupChart(optimized.groups, optimized);
  } else {
    renderGroups();
  }
  renderProfile();
}

function getPersonAreas(results) {
  if (Array.isArray(results.person_signed_areas) && results.person_signed_areas.length === results.persons.length) {
    return results.person_signed_areas;
  }
  return results.x.map((series) => computeSeriesSignedArea(results.time, series));
}

function evaluateGroup(groupIndices, results, K, weights) {
  const personAreas = getPersonAreas(results);
  const memberAreas = groupIndices.map((index) => personAreas[index]);
  const outcomeSum = sum(memberAreas);
  const avgOutcome = groupIndices.length ? outcomeSum / groupIndices.length : 0;
  let positiveInternal = 0;
  let negativeInternal = 0;

  groupIndices.forEach((receiverIndex) => {
    groupIndices.forEach((senderIndex) => {
      if (receiverIndex === senderIndex) {
        return;
      }
      positiveInternal += Math.max(K[receiverIndex][senderIndex], 0);
      negativeInternal += Math.max(-K[receiverIndex][senderIndex], 0);
    });
  });

  const negativePersonPenalty = sum(memberAreas.map((value) => Math.max(0, -value)));
  const mean = avgOutcome;
  const inequalityPenalty = memberAreas.length
    ? sum(memberAreas.map((value) => (value - mean) ** 2)) / memberAreas.length
    : 0;
  const score =
    weights.alpha * avgOutcome +
    weights.beta * positiveInternal -
    weights.gamma * negativeInternal -
    weights.delta * negativePersonPenalty -
    weights.epsilon * inequalityPenalty;

  return {
    score,
    avgOutcome,
    outcomeSum,
    positiveInternal,
    negativeInternal,
    negativePersonPenalty,
    inequalityPenalty,
    memberAreas,
  };
}

function groupCacheKey(groupIndices) {
  return groupIndices.slice().sort((left, right) => left - right).join("-");
}

function extractGroupMatrix(K, groupIndices) {
  return groupIndices.map((receiverIndex) => groupIndices.map((senderIndex) => K[receiverIndex][senderIndex]));
}

function computeInternalCouplingMetrics(groupIndices, K) {
  let positiveInternalCoupling = 0;
  let negativeInternalCoupling = 0;

  groupIndices.forEach((receiverIndex) => {
    groupIndices.forEach((senderIndex) => {
      if (receiverIndex === senderIndex) {
        return;
      }
      positiveInternalCoupling += Math.max(K[receiverIndex][senderIndex], 0);
      negativeInternalCoupling += Math.max(-K[receiverIndex][senderIndex], 0);
    });
  });

  return {
    positiveInternalCoupling,
    negativeInternalCoupling,
  };
}

function variance(values) {
  if (!values.length) {
    return 0;
  }
  const mean = sum(values) / values.length;
  return sum(values.map((value) => (value - mean) ** 2)) / values.length;
}

function simulateCandidateGroup(groupIndices, senderLocalIndex, options = {}) {
  const persons = groupIndices.map((memberIndex) => state.teamData.persons[memberIndex]);
  const parameters = groupIndices.map((memberIndex) => ({ ...state.teamData.parameters[memberIndex] }));
  const KGroup = extractGroupMatrix(state.teamData.K, groupIndices);
  const impulseOptions = { ...DEFAULT_GROUP_IMPULSE, ...options };
  const events = [
    {
      id: `group-${groupCacheKey(groupIndices)}-sender-${senderLocalIndex}`,
      senderIndex: senderLocalIndex,
      senderName: persons[senderLocalIndex],
      amplitude: Number(impulseOptions.amplitude),
      time: Number(impulseOptions.time),
      width: Number(impulseOptions.width),
      type: impulseOptions.type || "gaussian",
      label: impulseOptions.label || "Gruppenimpuls",
    },
  ];
  const result = simulateScenario(persons, parameters, KGroup, events);
  const integrals = result.x.map((series) => computeSeriesSignedArea(result.time, series));
  const negativeIntegralPenalty = sum(integrals.map((integral) => Math.max(0, -integral)));
  const peakNegative = Math.min(0, ...result.x.flat());

  return {
    time: result.time,
    x: result.x,
    integrals,
    totalIntegral: sum(integrals),
    minIntegral: integrals.length ? Math.min(...integrals) : 0,
    varianceIntegral: variance(integrals),
    negativeIntegralPenalty,
    peakNegative,
    senderLocalIndex,
  };
}

function findBestInternalSenderForGroup(groupIndices, weights) {
  let bestSenderGlobalIndex = null;
  let bestSenderLocalIndex = null;
  let bestScore = -Infinity;
  let bestSimulation = null;
  const senderCandidates = groupIndices.map((senderGlobalIndex, senderLocalIndex) => {
    const simulation = simulateCandidateGroup(groupIndices, senderLocalIndex);
    const score =
      weights.productivity * simulation.totalIntegral +
      weights.fairness * simulation.minIntegral -
      weights.negativePenalty * simulation.negativeIntegralPenalty -
      weights.inequalityPenalty * simulation.varianceIntegral -
      weights.stability * Math.abs(simulation.peakNegative);

    if (score > bestScore) {
      bestSenderGlobalIndex = senderGlobalIndex;
      bestSenderLocalIndex = senderLocalIndex;
      bestScore = score;
      bestSimulation = simulation;
    }

    return {
      senderGlobalIndex,
      senderLocalIndex,
      senderName: state.teamData.persons[senderGlobalIndex],
      score,
      totalIntegral: simulation.totalIntegral,
      minIntegral: simulation.minIntegral,
      varianceIntegral: simulation.varianceIntegral,
      negativeIntegralPenalty: simulation.negativeIntegralPenalty,
      peakNegative: simulation.peakNegative,
    };
  });

  return {
    bestSenderGlobalIndex,
    bestSenderLocalIndex,
    bestScore,
    bestSimulation,
    senderCandidates,
  };
}

function evaluateGroupDynamically(groupIndices, weights) {
  const bestSenderResult = findBestInternalSenderForGroup(groupIndices, weights);
  const { positiveInternalCoupling, negativeInternalCoupling } = computeInternalCouplingMetrics(
    groupIndices,
    state.teamData.K,
  );
  const dynamicScore =
    bestSenderResult.bestScore + 0.4 * positiveInternalCoupling - 0.8 * negativeInternalCoupling;
  const bestSenderName =
    bestSenderResult.bestSenderGlobalIndex == null
      ? "Unbekannt"
      : state.teamData.persons[bestSenderResult.bestSenderGlobalIndex];

  return {
    score: dynamicScore,
    avgOutcome: groupIndices.length ? bestSenderResult.bestSimulation.totalIntegral / groupIndices.length : 0,
    outcomeSum: bestSenderResult.bestSimulation.totalIntegral,
    positiveInternal: positiveInternalCoupling,
    negativeInternal: negativeInternalCoupling,
    negativePersonPenalty: bestSenderResult.bestSimulation.negativeIntegralPenalty,
    inequalityPenalty: bestSenderResult.bestSimulation.varianceIntegral,
    memberAreas: bestSenderResult.bestSimulation.integrals,
    bestSenderGlobalIndex: bestSenderResult.bestSenderGlobalIndex,
    bestSenderLocalIndex: bestSenderResult.bestSenderLocalIndex,
    bestSenderName,
    bestSimulation: bestSenderResult.bestSimulation,
    bestScore: bestSenderResult.bestScore,
    senderCandidates: bestSenderResult.senderCandidates,
    positiveInternalCoupling,
    negativeInternalCoupling,
  };
}

function evaluatePartition(groups, results, K, weights, mode, cache = new Map()) {
  if (mode === "dynamicGroupSimulation") {
    const averageGroupSize = results.persons.length / groups.length;
    const groupEvaluations = groups.map((groupIndices) => {
      const key = groupCacheKey(groupIndices);
      if (!cache.has(key)) {
        cache.set(key, evaluateGroupDynamically(groupIndices, weights));
      }
      return cache.get(key);
    });
    const sizePenalty = sum(groups.map((groupIndices) => (groupIndices.length - averageGroupSize) ** 2));
    const fairnessBonus = Math.min(...groupEvaluations.map((entry) => entry.score));
    const groupBalancePenalty = weights.balancePenalty * sizePenalty;
    return {
      totalScore: sum(groupEvaluations.map((entry) => entry.score)) + fairnessBonus - groupBalancePenalty,
      groupEvaluations,
      sizePenalty,
      fairnessBonus,
      groupBalancePenalty,
    };
  }

  const averageGroupSize = results.persons.length / groups.length;
  const groupEvaluations = groups.map((groupIndices) => evaluateGroup(groupIndices, results, K, weights));
  const sizePenalty = sum(groups.map((groupIndices) => (groupIndices.length - averageGroupSize) ** 2));
  const totalScore = sum(groupEvaluations.map((entry) => entry.score)) - weights.eta * sizePenalty;
  return {
    totalScore,
    groupEvaluations,
    sizePenalty,
  };
}

function createRandomBalancedPartition(n, groupCount) {
  const indices = Array.from({ length: n }, (_, index) => index);
  for (let index = indices.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [indices[index], indices[swapIndex]] = [indices[swapIndex], indices[index]];
  }
  const groups = Array.from({ length: groupCount }, () => []);
  indices.forEach((value, index) => {
    groups[index % groupCount].push(value);
  });
  return groups;
}

function clonePartition(groups) {
  return groups.map((group) => [...group]);
}

function improvePartitionBySwaps(groups, results, K, weights, mode, cache, maxPasses = 20) {
  let bestGroups = clonePartition(groups);
  let bestEvaluation = evaluatePartition(bestGroups, results, K, weights, mode, cache);

  for (let pass = 0; pass < maxPasses; pass += 1) {
    let improved = false;
    let candidateBestGroups = bestGroups;
    let candidateBestEvaluation = bestEvaluation;

    for (let leftGroupIndex = 0; leftGroupIndex < bestGroups.length; leftGroupIndex += 1) {
      for (let rightGroupIndex = leftGroupIndex + 1; rightGroupIndex < bestGroups.length; rightGroupIndex += 1) {
        for (let leftIndex = 0; leftIndex < bestGroups[leftGroupIndex].length; leftIndex += 1) {
          for (let rightIndex = 0; rightIndex < bestGroups[rightGroupIndex].length; rightIndex += 1) {
            const nextGroups = clonePartition(bestGroups);
            [nextGroups[leftGroupIndex][leftIndex], nextGroups[rightGroupIndex][rightIndex]] = [
              nextGroups[rightGroupIndex][rightIndex],
              nextGroups[leftGroupIndex][leftIndex],
            ];
            const nextEvaluation = evaluatePartition(nextGroups, results, K, weights, mode, cache);
            if (nextEvaluation.totalScore > candidateBestEvaluation.totalScore) {
              candidateBestGroups = nextGroups;
              candidateBestEvaluation = nextEvaluation;
              improved = true;
            }
          }
        }
      }
    }

    if (!improved) {
      break;
    }

    bestGroups = candidateBestGroups;
    bestEvaluation = candidateBestEvaluation;
  }

  return {
    groups: bestGroups,
    evaluation: bestEvaluation,
  };
}

async function improvePartitionBySwapsAsync(groups, results, K, weights, mode, cache, maxPasses, onProgress) {
  let bestGroups = clonePartition(groups);
  let bestEvaluation = evaluatePartition(bestGroups, results, K, weights, mode, cache);
  const estimatedComparisonsPerPass = Math.max(1, estimateSwapComparisonCount(bestGroups));
  const estimatedTotalComparisons = Math.max(1, estimatedComparisonsPerPass * maxPasses);
  let completedComparisons = 0;
  let sinceLastYield = 0;

  for (let pass = 0; pass < maxPasses; pass += 1) {
    let improved = false;
    let candidateBestGroups = bestGroups;
    let candidateBestEvaluation = bestEvaluation;

    for (let leftGroupIndex = 0; leftGroupIndex < bestGroups.length; leftGroupIndex += 1) {
      for (let rightGroupIndex = leftGroupIndex + 1; rightGroupIndex < bestGroups.length; rightGroupIndex += 1) {
        for (let leftIndex = 0; leftIndex < bestGroups[leftGroupIndex].length; leftIndex += 1) {
          for (let rightIndex = 0; rightIndex < bestGroups[rightGroupIndex].length; rightIndex += 1) {
            const nextGroups = clonePartition(bestGroups);
            [nextGroups[leftGroupIndex][leftIndex], nextGroups[rightGroupIndex][rightIndex]] = [
              nextGroups[rightGroupIndex][rightIndex],
              nextGroups[leftGroupIndex][leftIndex],
            ];
            const nextEvaluation = evaluatePartition(nextGroups, results, K, weights, mode, cache);
            if (nextEvaluation.totalScore > candidateBestEvaluation.totalScore) {
              candidateBestGroups = nextGroups;
              candidateBestEvaluation = nextEvaluation;
              improved = true;
            }

            completedComparisons += 1;
            sinceLastYield += 1;
            if (sinceLastYield >= 20) {
              const progress = 70 + (Math.min(completedComparisons, estimatedTotalComparisons) / estimatedTotalComparisons) * 30;
              onProgress(progress, `Feinjustiere Gruppentausch ${pass + 1}/${maxPasses}...`);
              await yieldToBrowser();
              sinceLastYield = 0;
            }
          }
        }
      }
    }

    if (!improved) {
      break;
    }

    bestGroups = candidateBestGroups;
    bestEvaluation = candidateBestEvaluation;
  }

  onProgress(100, "Dynamische Gruppenzuordnung abgeschlossen.");
  return {
    groups: bestGroups,
    evaluation: bestEvaluation,
  };
}

function estimateSwapComparisonCount(groups) {
  let comparisons = 0;
  for (let leftGroupIndex = 0; leftGroupIndex < groups.length; leftGroupIndex += 1) {
    for (let rightGroupIndex = leftGroupIndex + 1; rightGroupIndex < groups.length; rightGroupIndex += 1) {
      comparisons += groups[leftGroupIndex].length * groups[rightGroupIndex].length;
    }
  }
  return comparisons;
}

function optimizeGroupsBalanced(results, K, groupCount, mode) {
  const weights = { ...OPTIMIZATION_MODES[mode].weights };
  const dynamicScoreCache = mode === "dynamicGroupSimulation" ? new Map() : null;
  const searchIterations =
    mode === "dynamicGroupSimulation" ? DYNAMIC_RANDOM_GROUP_SEARCH_ITERATIONS : RANDOM_GROUP_SEARCH_ITERATIONS;
  const swapPasses = mode === "dynamicGroupSimulation" ? DYNAMIC_SWAP_MAX_PASSES : 20;
  let bestGroups = createRandomBalancedPartition(results.persons.length, groupCount);
  let bestEvaluation = evaluatePartition(bestGroups, results, K, weights, mode, dynamicScoreCache);

  for (let iteration = 0; iteration < searchIterations; iteration += 1) {
    const groups = createRandomBalancedPartition(results.persons.length, groupCount);
    const evaluation = evaluatePartition(groups, results, K, weights, mode, dynamicScoreCache);
    if (evaluation.totalScore > bestEvaluation.totalScore) {
      bestGroups = groups;
      bestEvaluation = evaluation;
    }
  }

  const improved = improvePartitionBySwaps(bestGroups, results, K, weights, mode, dynamicScoreCache, swapPasses);
  return {
    groups: improved.groups,
    evaluation: improved.evaluation,
    mode,
    weights,
  };
}

async function optimizeGroupsBalancedAsync(results, K, groupCount, mode, onProgress = () => {}) {
  if (mode !== "dynamicGroupSimulation") {
    return optimizeGroupsBalanced(results, K, groupCount, mode);
  }

  const weights = { ...OPTIMIZATION_MODES[mode].weights };
  const dynamicScoreCache = new Map();
  const searchIterations = DYNAMIC_RANDOM_GROUP_SEARCH_ITERATIONS;
  const swapPasses = DYNAMIC_SWAP_MAX_PASSES;
  let bestGroups = createRandomBalancedPartition(results.persons.length, groupCount);
  let bestEvaluation = evaluatePartition(bestGroups, results, K, weights, mode, dynamicScoreCache);

  onProgress(5, "Teste Kandidatengruppen...");

  for (let iteration = 0; iteration < searchIterations; iteration += 1) {
    const groups = createRandomBalancedPartition(results.persons.length, groupCount);
    const evaluation = evaluatePartition(groups, results, K, weights, mode, dynamicScoreCache);
    if (evaluation.totalScore > bestEvaluation.totalScore) {
      bestGroups = groups;
      bestEvaluation = evaluation;
    }

    if ((iteration + 1) % 4 === 0 || iteration === searchIterations - 1) {
      const progress = 5 + ((iteration + 1) / searchIterations) * 65;
      onProgress(progress, `Teste Kandidatengruppen ${iteration + 1}/${searchIterations}...`);
      await yieldToBrowser();
    }
  }

  const improved = await improvePartitionBySwapsAsync(
    bestGroups,
    results,
    K,
    weights,
    mode,
    dynamicScoreCache,
    swapPasses,
    onProgress,
  );

  return {
    groups: improved.groups,
    evaluation: improved.evaluation,
    mode,
    weights,
  };
}

function findBestInternalSender(groupIndices, K, lambda = 1.5) {
  let best = null;
  groupIndices.forEach((senderIndex) => {
    let positiveReach = 0;
    let negativeReach = 0;
    groupIndices.forEach((receiverIndex) => {
      if (receiverIndex === senderIndex) {
        return;
      }
      positiveReach += Math.max(K[receiverIndex][senderIndex], 0);
      negativeReach += Math.max(-K[receiverIndex][senderIndex], 0);
    });
    const score = positiveReach - lambda * negativeReach;
    if (!best || score > best.score) {
      best = {
        senderIndex,
        senderName: state.results.persons[senderIndex],
        score,
        positiveReach,
        negativeReach,
      };
    }
  });
  return best;
}

function buildDynamicBestSenderSummary(evaluation) {
  return {
    senderIndex: evaluation.bestSenderGlobalIndex,
    senderName: evaluation.bestSenderName,
    score: evaluation.bestScore,
    positiveReach: evaluation.positiveInternalCoupling,
    negativeReach: evaluation.negativeInternalCoupling,
  };
}

function showTooltip(event, node) {
  tooltip.hidden = false;
  tooltip.innerHTML = `
    <strong>${node.id}</strong><br />
    Aktuelles x: ${node.currentX.toFixed(3)}<br />
    Soziale Anregung: ${node.socialForce.toFixed(3)}<br />
    Ausgehend: ${node.outgoing_abs.toFixed(3)}<br />
    Eingehend: ${node.incoming_abs.toFixed(3)}
  `;
  tooltip.style.left = `${event.clientX + 16}px`;
  tooltip.style.top = `${event.clientY + 16}px`;
}

function hideTooltip() {
  tooltip.hidden = true;
}

function handleSliderChange(event) {
  stopPlayback();
  setCurrentTimeIndex(Number(event.target.value));
}

function updateTimeReadout() {
  timeValue.textContent = state.results.time[state.currentTimeIndex].toFixed(2);
}

function setCurrentTimeIndex(index) {
  state.currentTimeIndex = Math.max(0, Math.min(index, state.results.time.length - 1));
  timeSlider.value = String(state.currentTimeIndex);
  renderTimeSeries();
  renderImpulseTimeline();
  renderProfile();
  updateTimeReadout();
}

function togglePlayback() {
  if (!state.results) {
    return;
  }
  if (state.isPlaying) {
    stopPlayback();
    simulationStatus.textContent = "Animation pausiert.";
    return;
  }
  if (state.currentTimeIndex >= state.results.time.length - 1) {
    setCurrentTimeIndex(0);
  }
  startPlayback();
  simulationStatus.textContent = "Animation läuft.";
}

function startPlayback() {
  stopPlayback();
  state.isPlaying = true;
  updatePlaybackButton();
  state.animationTimer = window.setInterval(() => {
    if (state.currentTimeIndex >= state.results.time.length - 1) {
      stopPlayback();
      simulationStatus.textContent = "Simulation bis zum Ende abgespielt.";
      return;
    }
    setCurrentTimeIndex(state.currentTimeIndex + 1);
  }, 40);
}

function stopPlayback() {
  if (state.animationTimer) {
    window.clearInterval(state.animationTimer);
    state.animationTimer = null;
  }
  state.isPlaying = false;
  updatePlaybackButton();
}

function updatePlaybackButton() {
  playPauseBtn.textContent = state.isPlaying ? "Animation pausieren" : "Animation starten";
}

function currentValueFor(personIndex) {
  return state.results.x[personIndex][state.currentTimeIndex] ?? 0;
}

async function handleUpload() {
  const input = document.getElementById("jsonUpload");
  if (!input) {
    return;
  }
  const [file] = input.files;
  if (!file) {
    if (uploadStatus) {
      uploadStatus.textContent = "Bitte zuerst eine JSON-Datei auswählen.";
    }
    return;
  }

  try {
    const payload = JSON.parse(await file.text());
    validateTeamData(payload);
    applyWorkingTeamData(payload);
    state.exampleImpulses = normalizeEvents(payload.events, payload.persons);
    state.impulses = state.exampleImpulses.map(cloneImpulse);
    state.selectedPerson = state.teamData.persons[0];
    stopPlayback();
    state.currentTimeIndex = 0;
    populatePersonSelects();
    populateProfileSelect();
    updateGroupCountFromInput();
    runSimulationAndRender("Eigene Daten geladen und direkt im Browser simuliert.");
    if (uploadStatus) {
      uploadStatus.textContent = state.normalizationNotice
        ? `Eigene Daten geladen. ${state.normalizationNotice}`
        : "Eigene Daten geladen. Du kannst nun neue Impulse setzen und die Simulation direkt im Browser starten.";
    }
  } catch (error) {
    if (uploadStatus) {
      uploadStatus.textContent = `Datei konnte nicht verarbeitet werden: ${error.message}`;
    }
  }
}

function resetToSampleData() {
  applyWorkingTeamData(state.baseTeamData);
  state.exampleImpulses = normalizeEvents(state.baseTeamData.events, state.baseTeamData.persons);
  state.impulses = state.exampleImpulses.map(cloneImpulse);
  state.selectedPerson = state.teamData.persons[0];
  stopPlayback();
  state.currentTimeIndex = 0;
  populatePersonSelects();
  populateProfileSelect();
  updateGroupCountFromInput();
  runSimulationAndRender("Beispieldaten wiederhergestellt und simuliert.");
  if (uploadStatus) {
    uploadStatus.textContent = state.normalizationNotice
      ? `Beispieldaten wiederhergestellt. ${state.normalizationNotice}`
      : "Beispieldaten wiederhergestellt.";
  }
}

function validateTeamData(data) {
  if (!Array.isArray(data.persons) || data.persons.length < 2) {
    throw new Error("Die Datei muss mindestens 2 Personen enthalten.");
  }
  if (!Array.isArray(data.parameters) || data.parameters.length !== data.persons.length) {
    throw new Error("parameters muss zu persons passen.");
  }
  if (!Array.isArray(data.K) || data.K.length !== data.persons.length) {
    throw new Error("K hat ungültige Dimensionen.");
  }
  if (
    data.K.some(
      (row, index) =>
        !Array.isArray(row) || row.length !== data.persons.length || Math.abs(row[index]) > 1e-9,
    )
  ) {
    throw new Error("K muss quadratisch sein und eine Null-Diagonale haben.");
  }
  data.parameters.forEach((parameter) => {
    ["name", "m", "d", "omega", "x0", "v0"].forEach((key) => {
      if (!(key in parameter)) {
        throw new Error(`Fehlender Parameterwert: ${key}`);
      }
    });
  });
}

function validateSimulationResults(results) {
  const n = results.persons.length;
  if (results.parameters.length !== n) {
    throw new Error("Parameteranzahl passt nicht zu den Personen.");
  }
  if (results.K.length !== n || results.K.some((row) => row.length !== n)) {
    throw new Error("Kopplungsmatrix hat ungültige Dimensionen.");
  }
  if (results.x.length !== n || results.v.length !== n) {
    throw new Error("Zustandsarrays x oder v haben ungültige Dimensionen.");
  }
  if (!Array.isArray(results.person_signed_areas) || results.person_signed_areas.length !== n) {
    throw new Error("Personenintegrale fehlen oder haben ungültige Dimensionen.");
  }
  if (results.K.some((row, rowIndex) => Math.abs(row[rowIndex]) > 1e-9)) {
    throw new Error("Die Diagonale von K muss 0 sein.");
  }
}

function computeColumnMetric(matrix, mapper) {
  return matrix[0].map((_, columnIndex) =>
    matrix.reduce((sumValue, row) => sumValue + mapper(row[columnIndex]), 0),
  );
}

function computeRowMetric(matrix, mapper) {
  return matrix.map((row) => row.reduce((sumValue, value) => sumValue + mapper(value), 0));
}

function computeCumulativeSignedArea(time, xSeries) {
  if (!time.length) {
    return [];
  }
  const cumulative = Array(time.length).fill(0);
  for (let index = 1; index < time.length; index += 1) {
    const dt = time[index] - time[index - 1];
    const previousTotal = sum(xSeries.map((series) => series[index - 1]));
    const currentTotal = sum(xSeries.map((series) => series[index]));
    cumulative[index] = cumulative[index - 1] + ((previousTotal + currentTotal) * dt) / 2;
  }
  return cumulative;
}

function computeSeriesSignedArea(time, series) {
  let total = 0;
  for (let index = 1; index < time.length; index += 1) {
    const dt = time[index] - time[index - 1];
    total += ((series[index - 1] + series[index]) * dt) / 2;
  }
  return total;
}

function updateGroupCountFromInput() {
  const parsedValue = Number(groupCountInput.value);
  const normalizedValue = Number.isFinite(parsedValue)
    ? Math.max(1, Math.min(Math.round(parsedValue), state.teamData?.persons.length || 1))
    : 1;
  state.groupCount = normalizedValue;
  groupCountInput.value = String(normalizedValue);
}

function updateOptimizationMode() {
  const nextMode = optimizationModeSelect.value;
  state.optimizationMode = OPTIMIZATION_MODES[nextMode] ? nextMode : "blended";
  optimizationModeSelect.value = state.optimizationMode;
}

function applyGroupOptimizationSettings(shouldUpdateStatus = true) {
  state.appliedGroupCount = state.groupCount;
  state.appliedOptimizationMode = state.optimizationMode;
  if (shouldUpdateStatus) {
    renderOptimizationInfo();
  }
}

function invalidateOptimizedGroupsCache() {
  state.optimizationRevision += 1;
  state.optimizedGroupsCache = new Map();
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function argMax(values) {
  return values.reduce((bestIndex, value, index, array) => (value > array[bestIndex] ? index : bestIndex), 0);
}

function argMin(values) {
  return values.reduce((bestIndex, value, index, array) => (value < array[bestIndex] ? index : bestIndex), 0);
}
