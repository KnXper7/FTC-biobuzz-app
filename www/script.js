const STORAGE_KEY = "biobuzz-matches";
const form = document.querySelector("#matchForm");
const matchHistory = document.querySelector("#matchHistory");

let matches = loadMatches();
let historyFilter = "all";

function loadMatches() {
    try {
        const savedMatches = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        return savedMatches.map(match => ({
            ...match,
            team: match.team === "blue" ? "blue" : "red",
            teamName: normalizeTeamName(match.teamName)
        }));
    } catch {
        return [];
    }
}

function normalizeTeamName(name) {
    return String(name || "").trim().replace(/\s+/g, " ");
}

function getTeamKey(match) {
    const name = normalizeTeamName(match.teamName).toLocaleLowerCase();
    return name ? `named:${name}` : `unnamed:${match.team}`;
}

function saveMatches() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(matches));
}

function numberValue(name) {
    return Number(form.elements[name].value) || 0;
}

function calculateCurrent() {
    const leave = numberValue("leave");
    const autoPark = numberValue("autoPark");
    const telePark = numberValue("telePark");
    const matchPoints =
        leave * 3 +
        autoPark * 5 +
        telePark * 5 +
        numberValue("autoHive") * 20 +
        numberValue("teleHive") * 20 +
        numberValue("cell") * 2 +
        numberValue("nectarBonus") * 5 +
        numberValue("flower") * 2 +
        numberValue("garden");

    const result = form.elements.result.value;
    let rankingPoints = 0;
    if (form.elements.swarm.checked) rankingPoints += 1;
    if (form.elements.pollinator1.checked) rankingPoints += 1;
    if (form.elements.pollinator2.checked) rankingPoints += 1;
    if (result === "win") rankingPoints += 3;
    if (result === "tie") rankingPoints += 1;

    document.querySelector("#liveMatchPoints").textContent = matchPoints;
    document.querySelector("#liveRankingPoints").textContent = rankingPoints;

    return { matchPoints, rankingPoints };
}

function getTeamGroups() {
    const groups = new Map();

    matches.forEach(match => {
        const key = getTeamKey(match);
        if (!groups.has(key)) {
            groups.set(key, {
                key,
                isUnnamed: key.startsWith("unnamed:"),
                matches: [],
                alliances: new Set()
            });
        }

        const group = groups.get(key);
        group.matches.push(match);
        group.alliances.add(match.team);
    });

    return [...groups.values()].map(group => {
        const latestNamedMatch = [...group.matches].reverse().find(match => match.teamName);
        const displayName = latestNamedMatch
            ? latestNamedMatch.teamName
            : `Unidentified ${group.alliances.has("blue") ? "Blue" : "Red"}`;
        const allianceLabel = group.alliances.size > 1
            ? "Red & Blue"
            : `${group.alliances.has("blue") ? "Blue" : "Red"} alliance`;

        return {
            ...group,
            displayName,
            allianceLabel,
            allianceClass: group.alliances.size > 1
                ? "mixed"
                : group.alliances.has("blue") ? "blue" : "red",
            cardClass: group.alliances.size > 1
                ? "mixed-team"
                : group.alliances.has("blue") ? "blue-team" : "red-team"
        };
    }).sort((a, b) => {
        if (a.isUnnamed !== b.isUnnamed) return a.isUnnamed ? 1 : -1;
        return a.displayName.localeCompare(b.displayName);
    });
}

function renderTeamSummaries() {
    const groups = getTeamGroups();
    const namedTeamCount = groups.filter(group => !group.isUnnamed).length;
    const teamCards = document.querySelector("#teamCards");

    document.querySelector("#teamCount").textContent =
        `${namedTeamCount} named ${namedTeamCount === 1 ? "team" : "teams"}`;

    if (!groups.length) {
        teamCards.innerHTML = `
            <div class="team-empty">
                Add a team name when recording a match to track that team individually.
            </div>`;
    } else {
        teamCards.innerHTML = groups.map(group => {
            const teamMatches = group.matches;
            const wins = teamMatches.filter(match => match.result === "win").length;
            const ties = teamMatches.filter(match => match.result === "tie").length;
            const losses = teamMatches.filter(match => match.result === "loss").length;
            const scores = teamMatches.map(match => Number(match.matchPoints) || 0);
            const averageScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;
            const rankingPoints = teamMatches.reduce(
                (sum, match) => sum + (Number(match.rankingPoints) || 0),
                0
            );

            return `
                <article class="team-summary-card ${group.cardClass}">
                    <div class="team-summary-heading">
                        <div class="team-identity">
                            <h3>${escapeHTML(group.displayName)}</h3>
                            <span class="team-affiliation ${group.allianceClass}">${group.allianceLabel}</span>
                        </div>
                        <button class="view-team-matches" type="button" data-filter="${escapeHTML(group.key)}">
                            View matches
                        </button>
                    </div>
                    <div class="team-summary-stats">
                        <span><b>${teamMatches.length}</b>Matches</span>
                        <span><b>${averageScore.toFixed(1)}</b>Avg pts</span>
                        <span><b>${Math.max(...scores)}</b>Best</span>
                        <span><b>${rankingPoints}</b>RP</span>
                        <span class="record-stat"><b>${wins}–${losses}–${ties}</b>W–L–T</span>
                    </div>
                </article>`;
        }).join("");
    }

    updateTeamFilterOptions(groups);
    updateTeamNameOptions(groups);
}

function updateTeamFilterOptions(groups) {
    const select = document.querySelector("#teamFilter");
    const selectedFilter = historyFilter;
    select.replaceChildren(
        new Option("All teams", "all"),
        new Option("Unidentified · Red alliance", "unnamed:red"),
        new Option("Unidentified · Blue alliance", "unnamed:blue")
    );

    groups.filter(group => !group.isUnnamed).forEach(group => {
        select.add(new Option(`${group.displayName} · ${group.allianceLabel}`, group.key));
    });

    if (![...select.options].some(option => option.value === selectedFilter)) {
        historyFilter = "all";
    }
    select.value = historyFilter;
}

function updateTeamNameOptions(groups) {
    const options = document.querySelector("#teamNameOptions");
    options.replaceChildren(
        ...groups
            .filter(group => !group.isUnnamed)
            .map(group => new Option(group.displayName, group.displayName))
    );
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function renderHistory() {
    const visibleMatches = historyFilter === "all"
        ? matches
        : matches.filter(match => getTeamKey(match) === historyFilter);

    document.querySelector("#historyCount").textContent =
        `${visibleMatches.length} ${visibleMatches.length === 1 ? "match" : "matches"}`;

    if (!visibleMatches.length) {
        const selectedTeam = getTeamGroups().find(group => group.key === historyFilter);
        matchHistory.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">✦</div>
                <p>${matches.length ? `No matches for ${escapeHTML(selectedTeam?.displayName || "this team")}` : "No matches yet"}</p>
                <span>${matches.length ? "Choose another team to see its results." : "Save a match to start tracking."}</span>
            </div>`;
        return;
    }

    matchHistory.innerHTML = [...visibleMatches].reverse().map(match => `
        <article class="history-item">
            <span class="history-result ${match.result}">
                ${match.result === "tie" ? "T" : match.result === "win" ? "W" : "L"}
            </span>
            <div class="history-details">
                <strong>Match ${match.matchNumber}</strong>
                <span class="team-label ${match.team}">
                    ${match.team === "blue" ? "Blue" : "Red"} alliance · ${escapeHTML(match.teamName || "Unnamed team")}
                </span>
            </div>
            <div class="history-scores">
                <strong>${match.matchPoints}</strong>
                <span>${match.rankingPoints} RP</span>
            </div>
            <button class="delete-match" type="button" data-id="${match.id}" title="Delete match" aria-label="Delete match ${match.matchNumber}">×</button>
        </article>
    `).join("");
}

function addNumberSteppers() {
    form.querySelectorAll('input[type="number"]').forEach(input => {
        const stepper = document.createElement("span");
        stepper.className = "number-stepper";
        input.parentNode.insertBefore(stepper, input);

        const label = input.closest("label")?.querySelector("b")?.textContent
            || input.labels?.[0]?.textContent.trim()
            || input.name;

        const makeButton = (direction, symbol, action) => {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "stepper-button";
            button.textContent = symbol;
            button.setAttribute("aria-label", `${action} ${label}`);
            button.addEventListener("click", () => {
                const current = Number(input.value) || 0;
                const step = Number(input.step) || 1;
                const minimum = input.min === "" ? -Infinity : Number(input.min);
                const maximum = input.max === "" ? Infinity : Number(input.max);
                const next = Math.min(maximum, Math.max(minimum, current + direction * step));
                if (next === current) return;

                input.value = String(next);
                input.dispatchEvent(new Event("input", { bubbles: true }));
            });
            return button;
        };

        stepper.append(
            makeButton(-1, "−", "Decrease"),
            input,
            makeButton(1, "+", "Increase")
        );
    });
}

addNumberSteppers();

form.addEventListener("input", calculateCurrent);
form.addEventListener("change", calculateCurrent);

form.addEventListener("submit", event => {
    event.preventDefault();

    const totals = calculateCurrent();
    const result = form.elements.result.value;
    const matchNumber = Number(form.elements.matchNumber.value);

    matches.push({
        id: `${Date.now()}-${matchNumber}`,
        matchNumber,
        result,
        team: form.elements.team.value,
        teamName: normalizeTeamName(form.elements.teamName.value),
        matchPoints: totals.matchPoints,
        rankingPoints: totals.rankingPoints,
        createdAt: new Date().toISOString()
    });

    saveMatches();
    historyFilter = "all";
    renderTeamSummaries();
    renderHistory();

    form.elements.matchNumber.value = matchNumber + 1;
    form.reset();
    form.elements.matchNumber.value = matchNumber + 1;
    form.querySelectorAll("details").forEach(section => {
        section.open = false;
    });
    calculateCurrent();
});

matchHistory.addEventListener("click", event => {
    const button = event.target.closest(".delete-match");
    if (!button) return;

    matches = matches.filter(match => match.id !== button.dataset.id);
    saveMatches();
    renderTeamSummaries();
    renderHistory();
});

document.querySelector("#clearAll").addEventListener("click", () => {
    if (!matches.length) return;
    if (!confirm("Clear every saved match?")) return;

    matches = [];
    historyFilter = "all";
    saveMatches();
    renderTeamSummaries();
    renderHistory();
});

document.querySelector("#teamFilter").addEventListener("change", event => {
    historyFilter = event.target.value;
    renderHistory();
});

document.querySelector("#teamCards").addEventListener("click", event => {
    const button = event.target.closest(".view-team-matches");
    if (!button) return;

    historyFilter = button.dataset.filter;
    document.querySelector("#teamFilter").value = historyFilter;
    renderHistory();
    document.querySelector("#matchHistory").scrollIntoView({
        behavior: "smooth",
        block: "nearest"
    });
});

function setNextMatchNumber() {
    const highest = matches.reduce(
        (maximum, match) => Math.max(maximum, Number(match.matchNumber) || 0),
        0
    );
    form.elements.matchNumber.value = highest + 1;
}

setNextMatchNumber();
renderTeamSummaries();
renderHistory();
calculateCurrent();