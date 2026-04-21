let SQL = null;
  let db = null;
  let currentResults = [];
  let currentIndex = 0;
  let previousScreen = 'home';

  async function initSqlJsEngine() {
    if (SQL) return SQL;
    SQL = await initSqlJs({
      locateFile: file => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.13.0/${file}`
    });
    return SQL;
  }

  function fillSelect(id, values, placeholder="-- any value --", formatter=null){
    const el = document.getElementById(id);
    el.innerHTML = "";
    const blank = document.createElement("option");
    blank.value = "";
    blank.textContent = placeholder;
    el.appendChild(blank);
    values.forEach(v => {
      const op = document.createElement("option");
      op.value = v ?? "";
      op.textContent = formatter ? formatter(v ?? "") : (v ?? "");
      el.appendChild(op);
    });
  }

  function showScreen(id){
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  }

  function goBack(){
    showScreen(previousScreen);
  }

  function clearGeneral(){
    [
      "g_ActualNB","g_CodeDesc","g_Brand","g_Model","g_PRODDATE_FROM","g_PRODDATE_TO","g_UtilisDesc",
      "g_Chassis","g_Moteur","g_dateaquisition","g_PreMiseCirc","g_CouleurDesc",
      "g_Prenom","g_Nom","g_NomMere","g_NoRegProp","g_BirthPlace","g_AgeProp",
      "g_TelProp","g_Addresse"
    ].forEach(id => document.getElementById(id).value = "");
    document.getElementById("generalStatus").textContent = "";
    fillSelect("g_Model", []);
  fillSelect("s_nb_code", [], "-- any value --", upperText);
      fillSelect("s_nb_code", getDistinctValues("CODE", "CODEDESC"), "-- any value --", codeToEnglishUpper);
  }

  function queryRows(sql, params={}) {
    if (!db) throw new Error("Database is not loaded yet.");
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  }

  function getDistinctValues(table, column) {
    const rows = queryRows(`SELECT DISTINCT ${column} AS value FROM ${table} WHERE ${column} IS NOT NULL AND TRIM(${column}) <> '' ORDER BY ${column}`);
    return rows.map(r => r.value);
  }

  function normalizeAccessPattern(value) {
    return String(value).replace(/\*/g, '%');
  }

  function codeToEnglishUpper(value) {
    const raw = String(value ?? "").trim();
    const map = {
      "ا":"A","أ":"A","إ":"A","آ":"A",
      "ب":"B","ت":"T","ث":"TH","ج":"J","ح":"H","خ":"KH",
      "د":"D","ذ":"DH","ر":"R","ز":"Z","س":"S","ش":"SH",
      "ص":"S","ض":"D","ط":"T","ظ":"Z","ع":"A","غ":"GH",
      "ف":"F","ق":"Q","ك":"K","ل":"L","م":"M","ن":"N",
      "ه":"H","و":"W","ي":"Y","ى":"A","ة":"H"
    };

    if (raw === "") return "";
    if (/^[A-Za-z0-9\-_/ ]+$/.test(raw)) return raw.toUpperCase();

    return raw.split("").map(ch => map[ch] ?? ch).join("").toUpperCase();
  }

  function upperText(value) {
    return String(value ?? "").toUpperCase();
  }

  function addTextCondition(clauses, params, field, value, useExact=false) {
    if (value == null || value === "") return;
    const paramName = field + "_" + clauses.length;
    if (useExact && !String(value).includes("*")) {
      clauses.push(`${field} = :${paramName}`);
      params[`:${paramName}`] = value;
    } else {
      clauses.push(`${field} LIKE :${paramName}`);
      params[`:${paramName}`] = normalizeAccessPattern(value);
    }
  }

  function addContainsCondition(clauses, params, field, value) {
    if (value == null || value === "") return;
    const paramName = field + "_" + clauses.length;
    clauses.push(`${field} LIKE :${paramName}`);
    params[`:${paramName}`] = `%${normalizeAccessPattern(value)}%`;
  }

  async function loadDatabaseFile() {
    const file = document.getElementById("dbFile").files[0];
    const status = document.getElementById("dbStatus");

    if (!file) {
      status.textContent = "Choose the database file first.";
      return;
    }

    try {
      status.textContent = "Loading sql.js...";
      await initSqlJsEngine();

      status.textContent = "Reading database file...";
      const bytes = new Uint8Array(await file.arrayBuffer());
      db = new SQL.Database(bytes);

      fillSelect("g_CodeDesc", getDistinctValues("CODE", "CODEDESC"), "-- any value --", codeToEnglishUpper);
      fillSelect("g_CouleurDesc", getDistinctValues("COULEUR", "COULEURDESC"));
      fillSelect("g_Brand", getDistinctValues("MARQUE", "MARQUEDESC"));
      fillSelect("g_Model", []);

      status.textContent = "Database loaded successfully.";
    } catch (err) {
      console.error(err);
      status.textContent = "Failed to load database: " + err.message;
    }
  }

  function ensureDbLoaded() {
    if (!db) {
      alert("Load the database first.");
      return false;
    }
    return true;
  }

  function loadTypesForSelectedBrand() {
    if (!db) return;
    const brand = document.getElementById("g_Brand").value.trim();
    if (!brand) {
      fillSelect("g_Model", []);
      return;
    }

    const brandRows = queryRows(
      `SELECT MARQUEID FROM MARQUE WHERE MARQUEDESC = :brand LIMIT 1`,
      {":brand": brand}
    );

    if (!brandRows.length) {
      fillSelect("g_Model", []);
      return;
    }

    const marqueId = brandRows[0].MARQUEID;
    const typeRows = queryRows(
      `SELECT TYPEDESC AS value FROM TYPE WHERE MARQUEID = :id AND TYPEDESC IS NOT NULL AND TRIM(TYPEDESC) <> '' ORDER BY TYPEDESC`,
      {":id": marqueId}
    );

    fillSelect("g_Model", typeRows.map(r => r.value));
  }

  function runGeneralSearch(){
    if (!ensureDbLoaded()) return;
    previousScreen = 'general-search';

    const clauses = [];
    const params = {};

    addTextCondition(clauses, params, "ActualNB", document.getElementById("g_ActualNB").value.trim(), true);
    addTextCondition(clauses, params, "CodeDesc", document.getElementById("g_CodeDesc").value.trim(), true);
    addTextCondition(clauses, params, "Brand", document.getElementById("g_Brand").value.trim(), true);
    addTextCondition(clauses, params, "Model", document.getElementById("g_Model").value.trim(), false);
    addContainsCondition(clauses, params, "UtilisDesc", document.getElementById("g_UtilisDesc").value.trim());
    addContainsCondition(clauses, params, "Chassis", document.getElementById("g_Chassis").value.trim());
    addContainsCondition(clauses, params, "Moteur", document.getElementById("g_Moteur").value.trim());
    addContainsCondition(clauses, params, "dateaquisition", document.getElementById("g_dateaquisition").value.trim());
    addContainsCondition(clauses, params, "PreMiseCirc", document.getElementById("g_PreMiseCirc").value.trim());
    addTextCondition(clauses, params, "CouleurDesc", document.getElementById("g_CouleurDesc").value.trim(), false);
    addContainsCondition(clauses, params, "Prenom", document.getElementById("g_Prenom").value.trim());
    addContainsCondition(clauses, params, "Nom", document.getElementById("g_Nom").value.trim());
    addContainsCondition(clauses, params, "NomMere", document.getElementById("g_NomMere").value.trim());
    addContainsCondition(clauses, params, "NoRegProp", document.getElementById("g_NoRegProp").value.trim());
    addContainsCondition(clauses, params, "BirthPlace", document.getElementById("g_BirthPlace").value.trim());
    addContainsCondition(clauses, params, "AgeProp", document.getElementById("g_AgeProp").value.trim());
    addContainsCondition(clauses, params, "TelProp", document.getElementById("g_TelProp").value.trim());
    addContainsCondition(clauses, params, "Addresse", document.getElementById("g_Addresse").value.trim());

    const yearFrom = document.getElementById("g_PRODDATE_FROM").value.trim();
    const yearTo = document.getElementById("g_PRODDATE_TO").value.trim();

    if (/^\d{4}$/.test(yearFrom)) {
      if (/^\d{4}$/.test(yearTo)) {
        clauses.push(`PRODDATE BETWEEN :yearFrom AND :yearTo`);
        params[":yearFrom"] = yearFrom;
        params[":yearTo"] = yearTo;
      } else {
        clauses.push(`PRODDATE = :yearExact`);
        params[":yearExact"] = yearFrom;
      }
    }

    const whereSql = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
    const sql = `SELECT * FROM CARMDI${whereSql} ORDER BY ActualNB`;
    const rows = queryRows(sql, params);

    document.getElementById("generalStatus").textContent = `Result count: ${rows.length}`;
    openResult(rows);
  }

  function searchByNumberAndCode(){
    if (!ensureDbLoaded()) return;
    previousScreen = 'search-nb';

    const numberValue = document.getElementById("s_nb").value.trim();
    const codeValue = document.getElementById("s_nb_code").value.trim();

    const clauses = [];
    const params = {};

    if (numberValue !== "") {
      if (numberValue.includes("*")) {
        clauses.push("ActualNB LIKE :nb");
        params[":nb"] = normalizeAccessPattern(numberValue);
      } else {
        clauses.push("CAST(ActualNB AS TEXT) = :nb");
        params[":nb"] = numberValue;
      }
    }

    if (codeValue !== "") {
      clauses.push("CodeDesc = :code");
      params[":code"] = codeValue;
    }

    const whereSql = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
    const rows = queryRows(`SELECT * FROM CARMDI${whereSql} ORDER BY ActualNB`, params);

    document.getElementById("nbStatus").textContent = `Result count: ${rows.length}`;
    openResult(rows);
  }

  function simpleSearch(field, inputId){
    if (!ensureDbLoaded()) return;
    const value = document.getElementById(inputId).value.trim();

    if(inputId === "s_chassis"){ previousScreen = 'search-chassis'; }
    if(inputId === "s_engine"){ previousScreen = 'search-engine'; }

    const rows = value === ""
      ? queryRows(`SELECT * FROM CARMDI ORDER BY ActualNB`)
      : queryRows(`SELECT * FROM CARMDI WHERE ${field} LIKE :value ORDER BY ActualNB`, {":value": `%${normalizeAccessPattern(value)}%`});

    if(inputId === "s_chassis"){ document.getElementById("chassisStatus").textContent = `Result count: ${rows.length}`; }
    if(inputId === "s_engine"){ document.getElementById("engineStatus").textContent = `Result count: ${rows.length}`; }

    openResult(rows);
  }

  function searchByName(){
    if (!ensureDbLoaded()) return;
    previousScreen = 'search-name';

    const clauses = [];
    const params = {};
    const nom = document.getElementById("s_nom").value.trim();
    const prenom = document.getElementById("s_prenom").value.trim();

    addTextCondition(clauses, params, "Nom", nom, false);
    addTextCondition(clauses, params, "Prenom", prenom, false);

    const whereSql = clauses.length ? ` WHERE ${clauses.join(" AND ")}` : "";
    const rows = queryRows(`SELECT * FROM CARMDI${whereSql} ORDER BY ActualNB`, params);

    document.getElementById("nameStatus").textContent = `Result count: ${rows.length}`;
    openResult(rows);
  }

  function openResult(rows){
    currentResults = rows;
    currentIndex = 0;
    showScreen('result-screen');
    displayResult();
  }

  function displayResult(){
    const status = document.getElementById("resultStatus");
    const map = [
      "ActualNB","CodeDesc","Brand","Model","PRODDATE","UtilisDesc","Chassis","Moteur",
      "dateaquisition","PreMiseCirc","CouleurDesc","NomMere",
      "NoRegProp","BirthPlace","AgeProp","TelProp","Addresse"
    ];

    if(!currentResults.length){
      [...map, "Nom", "Prenom"].forEach(k => {
        const el = document.getElementById("r_" + k);
        if (el) el.value = "";
      });
      status.textContent = "No results";
      return;
    }

    const row = currentResults[currentIndex];

    map.forEach(k => {
      const el = document.getElementById("r_" + k);
      if (el) el.value = row[k] ?? "";
    });

    // Important: swap RESULT VALUES only, not labels/positions
    if (document.getElementById("r_Nom")) {
      document.getElementById("r_Nom").value = row.Prenom ?? "";
    }
    if (document.getElementById("r_Prenom")) {
      document.getElementById("r_Prenom").value = row.Nom ?? "";
    }

    status.textContent = `Result ${currentIndex + 1} of ${currentResults.length}`;
  }

  function nextResult(){
    if(currentIndex < currentResults.length - 1){
      currentIndex++;
      displayResult();
    }
  }

  function prevResult(){
    if(currentIndex > 0){
      currentIndex--;
      displayResult();
    }
  }

  document.getElementById("loadDbBtn").addEventListener("click", loadDatabaseFile);
  document.getElementById("g_Brand").addEventListener("change", loadTypesForSelectedBrand);

  fillSelect("g_CodeDesc", [], "-- any value --", codeToEnglishUpper);
  fillSelect("g_CouleurDesc", []);
  fillSelect("g_Brand", []);
  fillSelect("g_Model", []);