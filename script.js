// State
let processes = [];
let processColors = {};
const colorPalette = [
    '#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6',
    '#ec4899', '#0ea5e9', '#14b8a6', '#6366f1', '#f43f5e'
];

// DOM Elements
const form = document.getElementById('process-form');
const pidInput = document.getElementById('pid');
const atInput = document.getElementById('arrival-time');
const btInput = document.getElementById('burst-time');
const priorityInput = document.getElementById('priority');
const tableBody = document.getElementById('process-table-body');
const clearAllBtn = document.getElementById('clear-all-btn');
const simulateBtn = document.getElementById('simulate-btn');
const algorithmSelect = document.getElementById('algorithm');
const ganttChart = document.getElementById('gantt-chart');
const ganttTimeline = document.getElementById('gantt-timeline');
const resultsTableBody = document.getElementById('results-table-body');
const avgTatEl = document.getElementById('avg-tat');
const avgWtEl = document.getElementById('avg-wt');
const insightsPanel = document.getElementById('algorithm-insights');
const insightText = document.getElementById('insight-text');

// Event Listeners
form.addEventListener('submit', addProcess);
clearAllBtn.addEventListener('click', clearAllProcesses);
simulateBtn.addEventListener('click', runSimulation);

// Pre-populate some data for convenience via hotkey (Optional, shift+P)
document.addEventListener('keydown', (e) => {
    if (e.shiftKey && e.key === 'P') {
        processes = [
            { pid: 'P1', at: 0, bt: 5, priority: 2 },
            { pid: 'P2', at: 1, bt: 3, priority: 1 },
            { pid: 'P3', at: 2, bt: 8, priority: 4 },
            { pid: 'P4', at: 3, bt: 6, priority: 3 }
        ];
        updateProcessTable();
    }
});

function addProcess(e) {
    e.preventDefault();

    const pid = pidInput.value.trim();
    const at = parseInt(atInput.value);
    const bt = parseInt(btInput.value);
    const priority = parseInt(priorityInput.value) || 0; // Default to 0 if empty

    if (!pid || isNaN(at) || isNaN(bt)) {
        alert("Please fill in all required fields correctly.");
        return;
    }

    if (processes.some(p => p.pid === pid)) {
        alert("Process ID already exists. Please use a unique ID.");
        return;
    }

    processes.push({ pid, at, bt, priority });

    // Assign a color
    const colorIndex = (processes.length - 1) % colorPalette.length;
    processColors[pid] = colorPalette[colorIndex];

    // Reset form
    pidInput.value = `P${processes.length + 1}`;

    updateProcessTable();
}

function removeProcess(index) {
    const p = processes[index];
    delete processColors[p.pid];
    processes.splice(index, 1);
    updateProcessTable();
}

function clearAllProcesses() {
    processes = [];
    processColors = {};
    updateProcessTable();
    // Reset simulation visual
    ganttChart.innerHTML = '<div class="placeholder-text">Run simulation to view Gantt chart</div>';
    ganttTimeline.innerHTML = '';
    resultsTableBody.innerHTML = '';
    avgTatEl.textContent = '0.00';
    avgWtEl.textContent = '0.00';
    insightsPanel.classList.add('hidden');
    pidInput.value = 'P1';
}

function updateProcessTable() {
    tableBody.innerHTML = '';
    processes.forEach((p, index) => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td><span style="display:inline-block; width:12px; height:12px; background:${processColors[p.pid]}; border-radius:50%; margin-right:8px; vertical-align:middle;"></span>${p.pid}</td>
            <td>${p.at}</td>
            <td>${p.bt}</td>
            <td>${p.priority}</td>
            <td><button class="delete-btn" onclick="removeProcess(${index})">Delete</button></td>
        `;
        tableBody.appendChild(row);
    });
}

// --------------------------------------------------------
// SIMILATION LOGIC
// --------------------------------------------------------

function runSimulation() {
    if (processes.length === 0) {
        alert("Please add at least one process.");
        return;
    }

    const algo = algorithmSelect.value;
    // Deep copy to avoid mutating original list's AT/BT if we needed preemption, 
    // but useful anyway to safely sort and add completion times
    let procs = JSON.parse(JSON.stringify(processes));
    let executionLog = [];

    if (algo === 'FCFS') {
        executionLog = simulateFCFS(procs);
        displayInsight("FCFS", "First-Come, First-Served simply executes processes in the order they arrive. It's fair but can lead to the 'Convoy Effect' where short processes get stuck waiting for a long process to finish, resulting in higher average waiting times.");
    } else if (algo === 'SJF') {
        executionLog = simulateSJF(procs);
        displayInsight("SJF", "Shortest Job First optimally minimizes the average waiting time by executing the shortest available processes first. However, it can cause 'starvation' for longer processes if short processes keep arriving.");
    } else if (algo === 'PRIORITY') {
        executionLog = simulatePriority(procs);
        displayInsight("Priority", `
            Priority Scheduling selects the highest priority process available. (Lower number = Higher Priority).
            <br><br>
            <strong>How Process Priority Affects Execution:</strong><br>
            • In this simulation, critical processes (lower priority number) preemptively bypass processes that arrived earlier but have lower priority (higher number).<br>
            • <em>Advantage:</em> Ensures important tasks are handled swiftly.<br>
            • <em>Disadvantage:</em> Can lead to <strong>Starvation</strong>: low-priority processes may wait indefinitely if high-priority processes continually arrive. (A solution to this in real systems is 'Aging').
        `);
    }

    renderGanttChart(executionLog);
    calculateAndDisplayResults(procs); // procs now has Completion Time (ct)
}

function displayInsight(algo, text) {
    insightsPanel.classList.remove('hidden');
    insightText.innerHTML = text;
}

// algorithms

function simulateFCFS(procs) {
    let log = [];
    let currentTime = 0;

    // Sort primarily by Arrival Time
    procs.sort((a, b) => a.at - b.at);

    for (let p of procs) {
        if (currentTime < p.at) {
            // CPU is idle
            log.push({ pid: 'IDLE', start: currentTime, end: p.at });
            currentTime = p.at;
        }

        log.push({ pid: p.pid, start: currentTime, end: currentTime + p.bt });
        currentTime += p.bt;
        p.ct = currentTime; // Completion time
    }
    return log;
}

function simulateSJF(procs) {
    // Non-Preemptive SJF
    let log = [];
    let currentTime = 0;
    let completed = 0;
    const n = procs.length;
    let isCompleted = new Array(n).fill(false);

    while (completed !== n) {
        let idx = -1;
        let minBT = Infinity;

        // Find available process with shortest burst time
        for (let i = 0; i < n; i++) {
            if (procs[i].at <= currentTime && !isCompleted[i]) {
                if (procs[i].bt < minBT) {
                    minBT = procs[i].bt;
                    idx = i;
                } else if (procs[i].bt === minBT) {
                    // Tie breaker: Arrival time
                    if (procs[i].at < procs[idx].at) {
                        idx = i;
                    }
                }
            }
        }

        if (idx !== -1) {
            // Execute process
            let p = procs[idx];
            log.push({ pid: p.pid, start: currentTime, end: currentTime + p.bt });
            currentTime += p.bt;
            p.ct = currentTime;
            isCompleted[idx] = true;
            completed++;
        } else {
            // Idle time
            // Find the next arrival time
            let nextAT = Infinity;
            for (let i = 0; i < n; i++) {
                if (!isCompleted[i] && procs[i].at > currentTime && procs[i].at < nextAT) {
                    nextAT = procs[i].at;
                }
            }
            log.push({ pid: 'IDLE', start: currentTime, end: nextAT });
            currentTime = nextAT;
        }
    }
    return log;
}

function simulatePriority(procs) {
    // Non-Preemptive Priority (Lower number = Higher Priority)
    let log = [];
    let currentTime = 0;
    let completed = 0;
    const n = procs.length;
    let isCompleted = new Array(n).fill(false);

    while (completed !== n) {
        let idx = -1;
        let highestPriority = Infinity; // Lower number is higher priority

        // Find available process with highest priority
        for (let i = 0; i < n; i++) {
            if (procs[i].at <= currentTime && !isCompleted[i]) {
                if (procs[i].priority < highestPriority) {
                    highestPriority = procs[i].priority;
                    idx = i;
                } else if (procs[i].priority === highestPriority) {
                    // Tie breaker: Arrival time
                    if (idx === -1 || procs[i].at < procs[idx].at) {
                        idx = i;
                    }
                }
            }
        }

        if (idx !== -1) {
            // Execute process
            let p = procs[idx];
            log.push({ pid: p.pid, start: currentTime, end: currentTime + p.bt });
            currentTime += p.bt;
            p.ct = currentTime;
            isCompleted[idx] = true;
            completed++;
        } else {
            // Idle time
            let nextAT = Infinity;
            for (let i = 0; i < n; i++) {
                if (!isCompleted[i] && procs[i].at > currentTime && procs[i].at < nextAT) {
                    nextAT = procs[i].at;
                }
            }
            log.push({ pid: 'IDLE', start: currentTime, end: nextAT });
            currentTime = nextAT;
        }
    }
    return log;
}

// --------------------------------------------------------
// VISUALIZATION & METRICS
// --------------------------------------------------------

function renderGanttChart(log) {
    ganttChart.innerHTML = '';
    ganttTimeline.innerHTML = '';

    if (log.length === 0) return;

    const totalTime = log[log.length - 1].end;

    // Add initial marker
    addTimeMarker(0, 0);

    log.forEach((entry, idx) => {
        const duration = entry.end - entry.start;
        const widthPercent = (duration / totalTime) * 100;

        const block = document.createElement('div');
        block.className = `gantt-block ${entry.pid === 'IDLE' ? 'idle' : ''}`;
        block.style.width = `${widthPercent}%`;

        if (entry.pid !== 'IDLE') {
            block.style.backgroundColor = processColors[entry.pid];
            block.innerText = entry.pid;
            block.title = `${entry.pid} (Start: ${entry.start}, End: ${entry.end})`;
        } else {
            block.title = `Idle Time (Start: ${entry.start}, End: ${entry.end})`;
        }

        ganttChart.appendChild(block);

        // Calculate position for time marker
        const rightPercent = (entry.end / totalTime) * 100;
        addTimeMarker(entry.end, rightPercent);
    });
}

function addTimeMarker(time, percentPosition) {
    // Avoid drawing overlapping markers if they are very close
    const existingMarkers = Array.from(document.querySelectorAll('.time-marker'));
    const isOverlapping = existingMarkers.some(m => {
        const mPos = parseFloat(m.style.left);
        return Math.abs(mPos - percentPosition) < 2; // threshold
    });

    if (!isOverlapping || time === 0) {
        const marker = document.createElement('div');
        marker.className = 'time-marker';
        marker.innerText = time;
        marker.style.left = `${percentPosition}%`;
        ganttTimeline.appendChild(marker);
    }
}

function calculateAndDisplayResults(procs) {
    let totalTAT = 0;
    let totalWT = 0;

    resultsTableBody.innerHTML = '';

    // Sort by PID for ordered output display
    procs.sort((a, b) => {
        const numA = parseInt(a.pid.replace(/^\D+/g, ''));
        const numB = parseInt(b.pid.replace(/^\D+/g, ''));
        return numA - numB;
    });

    procs.forEach(p => {
        // Calculations:
        // Turnaround Time (TAT) = Completion Time (CT) - Arrival Time (AT)
        // Waiting Time (WT) = Turnaround Time (TAT) - Burst Time (BT)
        const tat = p.ct - p.at;
        const wt = tat - p.bt;

        totalTAT += tat;
        totalWT += wt;

        const row = document.createElement('tr');
        row.innerHTML = `
            <td><span style="display:inline-block; width:12px; height:12px; background:${processColors[p.pid]}; border-radius:50%; margin-right:8px; vertical-align:middle;"></span>${p.pid}</td>
            <td>${p.at}</td>
            <td>${p.bt}</td>
            <td>${p.ct}</td>
            <td><strong>${tat}</strong></td>
            <td><strong>${wt}</strong></td>
        `;
        resultsTableBody.appendChild(row);
    });

    const n = procs.length;
    avgTatEl.textContent = (totalTAT / n).toFixed(2);
    avgWtEl.textContent = (totalWT / n).toFixed(2);
}

// Initialization
pidInput.value = 'P1';
