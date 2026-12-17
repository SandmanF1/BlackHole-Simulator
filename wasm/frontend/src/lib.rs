// Núcleo de frontend en Rust compilado a wasm32-unknown-unknown (W3).
// ABI mínimo: fw_alloc/fw_call JSON; la lógica pura (hooks, keymap, settings,
// panel, input) vive aquí; JS solo es shell DOM/Storage/WebGPU.
use serde_json::{json, Map, Value};
use std::sync::atomic::{AtomicUsize, Ordering};

static OUT_PTR: AtomicUsize = AtomicUsize::new(0);
static OUT_LEN: AtomicUsize = AtomicUsize::new(0);

fn set_output(bytes: Vec<u8>) {
    let len = bytes.len();
    let boxed = bytes.into_boxed_slice();
    let ptr = Box::into_raw(boxed) as *mut u8;
    let old_ptr = OUT_PTR.swap(ptr as usize, Ordering::SeqCst);
    let old_len = OUT_LEN.swap(len, Ordering::SeqCst);
    if old_ptr != 0 {
        unsafe {
            drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(old_ptr as *mut u8, old_len)));
        }
    }
}

#[no_mangle]
pub extern "C" fn fw_alloc(len: usize) -> *mut u8 {
    let mut buf = vec![0u8; len].into_boxed_slice();
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn fw_result_ptr() -> *const u8 {
    OUT_PTR.load(Ordering::SeqCst) as *const u8
}

#[no_mangle]
pub extern "C" fn fw_result_len() -> usize {
    OUT_LEN.load(Ordering::SeqCst)
}

#[no_mangle]
pub extern "C" fn fw_call(ptr: *mut u8, len: usize) {
    let input = unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)) };
    let response = match serde_json::from_slice::<Value>(&input) {
        Ok(req) => {
            let op = req.get("op").and_then(Value::as_str).unwrap_or("").to_string();
            let args = req.get("args").cloned().unwrap_or(Value::Null);
            match dispatch(&op, &args) {
                Ok(value) => json!({"ok": true, "value": value}),
                Err(err) => json!({"ok": false, "error": err}),
            }
        }
        Err(err) => json!({"ok": false, "error": format!("fw_call: JSON inválido: {err}")}),
    };
    let bytes = serde_json::to_vec(&response).unwrap_or_else(|_| b"{\"ok\":false,\"error\":\"serialize\"}".to_vec());
    set_output(bytes);
}

fn dispatch(op: &str, args: &Value) -> Result<Value, String> {
    match op {
        "hooks.parse" => hooks_parse(args),
        "keymap.constants" => Ok(keymap_constants()),
        "keymap.validate" => {
            let map = &args["map"];
            let wh = args.get("where").and_then(Value::as_str).unwrap_or("keymap");
            keymap_validate(map, wh)?;
            Ok(Value::Null)
        }
        "keymap.conflicts" => keymap_conflicts(&args["map"]),
        "keymap.serialize" => keymap_serialize(&args["map"]),
        "keymap.parse" => keymap_parse(&args["json"]),
        "keymap.remap" => keymap_remap(&args["map"], &args["actionId"], &args["code"]),
        "settings.constants" => settings_constants(args),
        "settings.validate" => {
            let cfg = &args["cfg"];
            let wh = args.get("where").and_then(Value::as_str).unwrap_or("settings");
            settings_validate(&args["settings"], wh, cfg)?;
            Ok(Value::Null)
        }
        "settings.quality" => settings_quality(&args["id"], &args["cfg"]),
        "settings.serialize" => settings_serialize(&args["settings"], &args["cfg"]),
        "settings.parse" => settings_parse(&args["json"], &args["cfg"]),
        "panel.constants" => Ok(panel_constants(&args["cfg"])),
        "panel.keyName" => panel_key_name(&args["code"]),
        "panel.controls" => panel_controls(&args["map"], args.get("instructions").is_some()),
        "panel.instructions" => Ok(instructions_value()),
        "panel.params" => panel_params(&args["settings"], &args["cfg"]),
        "panel.applyParam" => panel_apply_param(&args["settings"], &args["id"], &args["value"], &args["cfg"]),
        "input.edgeAction" => input_edge_action(&args["code"], &args["edges"]),
        "input.validateCode" => input_validate_code(&args["code"]),
        "input.validateNumber" => input_validate_number(&args["value"]),
        "input.validatePress" => input_validate_press(&args["button"], &args["pressed"]),
        "input.buildFrame" => input_build_frame(args),
        "input.toShipCommands" => input_to_ship(&args["frame"]),
        _ => Err(format!("fw_call: operación desconocida '{op}'")),
    }
}

fn as_str<'a>(v: &'a Value, what: &str) -> Result<&'a str, String> {
    v.as_str().ok_or_else(|| format!("{what}: se esperaba string"))
}
fn as_obj<'a>(v: &'a Value, what: &str) -> Result<&'a Map<String, Value>, String> {
    v.as_object().ok_or_else(|| format!("{what}: se esperaba objeto"))
}
fn show(v: &Value) -> String {
    match v {
        Value::Null => "null".into(),
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}
fn js_num(x: f64) -> String {
    if x == 0.0 { return "0".into(); }
    if x.fract() == 0.0 && x.abs() < 1e15 { return format!("{}", x as i64); }
    let s = x.to_string();
    s
}
fn json_quote(s: &str) -> String {
    serde_json::to_string(s).unwrap_or_else(|_| "\"\"".into())
}

// ---------------- hooks.js ----------------
fn parse_u_digits(s: &str) -> f64 {
    s.parse::<f64>().unwrap_or(f64::INFINITY)
}
fn int_hook(query: &str, name: &str) -> Option<f64> {
    let bytes = query.as_bytes();
    let target = format!("{name}=");
    let tb = target.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() {
        let boundary = i == 0 || bytes[i - 1] == b'?' || bytes[i - 1] == b'&';
        if boundary && bytes.len() >= i + tb.len() && &bytes[i..i + tb.len()] == tb {
            let mut j = i + tb.len();
            let start = j;
            while j < bytes.len() && bytes[j].is_ascii_digit() { j += 1; }
            if j > start && (j == bytes.len() || bytes[j] == b'&') {
                return Some(parse_u_digits(&query[start..j]));
            }
        }
        i += 1;
    }
    None
}
fn str_hook<'a>(query: &'a str, name: &str, vals: &[&'a str]) -> Option<&'a str> {
    let bytes = query.as_bytes();
    let prefix = format!("{name}=");
    let pb = prefix.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() {
        let boundary = i == 0 || bytes[i - 1] == b'?' || bytes[i - 1] == b'&';
        if boundary && bytes.len() >= i + pb.len() && &bytes[i..i + pb.len()] == pb {
            let start = i + pb.len();
            for v in vals {
                let end = start + v.len();
                if end <= bytes.len() && &query[start..end] == *v && (end == bytes.len() || bytes[end] == b'&') {
                    return Some(*v);
                }
            }
        }
        i += 1;
    }
    None
}
fn parse_num_token(s: &str) -> Option<f64> {
    if s.is_empty() { return None; }
    let bytes = s.as_bytes();
    let mut i = 0usize;
    if bytes[0] == b'-' { i = 1; }
    let d0 = i;
    while i < bytes.len() && bytes[i].is_ascii_digit() { i += 1; }
    if i == d0 { return None; }
    if i < bytes.len() {
        if bytes[i] != b'.' { return None; }
        i += 1;
        let f0 = i;
        while i < bytes.len() && bytes[i].is_ascii_digit() { i += 1; }
        if i == f0 { return None; }
    }
    if i != bytes.len() { return None; }
    s.parse::<f64>().ok()
}
fn triple_hook(query: &str) -> Option<Vec<Value>> {
    let bytes = query.as_bytes();
    let prefix = "campos=";
    let pb = prefix.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() {
        let boundary = i == 0 || bytes[i - 1] == b'?' || bytes[i - 1] == b'&';
        if boundary && bytes.len() >= i + pb.len() && &bytes[i..i + pb.len()] == pb {
            let rest = &query[i + pb.len()..];
            let end = rest.find('&').unwrap_or(rest.len());
            let token = &rest[..end];
            let parts: Vec<&str> = token.split(',').collect();
            if parts.len() == 3 {
                let mut vals = Vec::with_capacity(3);
                let mut ok = true;
                for p in parts {
                    match parse_num_token(p) {
                        Some(x) if x.is_finite() => vals.push(json!(x)),
                        _ => { ok = false; break; }
                    }
                }
                if ok { return Some(vals); }
                return None;
            }
            return None;
        }
        i += 1;
    }
    None
}
fn hooks_parse(args: &Value) -> Result<Value, String> {
    let query = as_str(&args["query"], "parseProbeQuery: query")?;
    let cfg = &args["cfg"];
    let render_steps = cfg["renderSteps"].as_f64().unwrap_or(384.0);
    let render_steps_cap = cfg["renderStepsCap"].as_f64().unwrap_or(512.0);
    let probe_cap = cfg["probeCap"].as_f64().unwrap_or(100000.0);
    let flash_cap = cfg["flashCap"].as_f64().unwrap_or(2400.0);
    let max_spin = cfg["maxSpin"].as_f64().unwrap_or(0.999);
    let probe = int_hook(query, "probe").map(|v| v.min(probe_cap));
    let steps = int_hook(query, "steps").map(|v| v.max(1.0).min(render_steps_cap)).unwrap_or(render_steps);
    let flash = int_hook(query, "flash").map(|v| v.min(flash_cap));
    let cam = str_hook(query, "cam", &["ship", "free"]);
    let preset = str_hook(query, "preset", &["1", "2", "3", "4"]).map(|s| s.parse::<i64>().unwrap_or(0));
    let shot = int_hook(query, "shot").map(|v| if v != 0.0 { 1 } else { 0 }).unwrap_or(0);
    let disk = int_hook(query, "disk").map(|v| if v != 0.0 { 1 } else { 0 }).unwrap_or(0);
    let phys = int_hook(query, "phys").map(|v| if v.is_finite() { json!(v) } else { Value::Null }).unwrap_or(Value::Null);
    let overlay = int_hook(query, "overlay").map(|v| if v != 0.0 { 1 } else { 0 });
    let lens = int_hook(query, "lens").map(|v| if v != 0.0 { 1 } else { 0 });
    let grav = int_hook(query, "grav").map(|v| if v != 0.0 { 1 } else { 0 });
    let spin = int_hook(query, "spin").map(|v| v.min((max_spin * 1000.0).round()) / 1000.0);
    let panel = int_hook(query, "panel").map(|v| if v != 0.0 { 1 } else { 0 });
    let mut map = Map::new();
    map.insert("probe".into(), probe.map(|v| if v.is_finite() { json!(v) } else { json!(probe_cap) }).unwrap_or(Value::Null));
    map.insert("steps".into(), json!(steps));
    map.insert("shot".into(), json!(shot));
    map.insert("disk".into(), json!(disk));
    map.insert("cam".into(), cam.map(|s| json!(s)).unwrap_or(Value::Null));
    map.insert("campos".into(), triple_hook(query).map(Value::Array).unwrap_or(Value::Null));
    map.insert("flash".into(), flash.map(|v| json!(v)).unwrap_or(Value::Null));
    map.insert("phys".into(), phys);
    map.insert("preset".into(), preset.map(|v| json!(v)).unwrap_or(Value::Null));
    map.insert("overlay".into(), overlay.map(|v| json!(v)).unwrap_or(Value::Null));
    map.insert("lens".into(), lens.map(|v| json!(v)).unwrap_or(Value::Null));
    map.insert("grav".into(), grav.map(|v| json!(v)).unwrap_or(Value::Null));
    map.insert("spin".into(), spin.map(|v| json!(v)).unwrap_or(Value::Null));
    map.insert("panel".into(), panel.map(|v| json!(v)).unwrap_or(Value::Null));
    Ok(Value::Object(map))
}

// ---------------- keymap.js ----------------
const KEYMAP_VERSION: i64 = 1;
const AXES: [&str; 5] = ["thrustForward", "thrustLeft", "thrustUp", "camYaw", "camPitch"];

fn thrust_keys() -> Vec<(&'static str, &'static str, i64)> {
    vec![
        ("KeyW", "thrustForward", 1), ("KeyS", "thrustForward", -1),
        ("KeyA", "thrustLeft", 1), ("KeyD", "thrustLeft", -1),
        ("Space", "thrustUp", 1), ("KeyX", "thrustUp", -1),
    ]
}
fn cam_keys() -> Vec<(&'static str, &'static str, i64)> {
    vec![
        ("ArrowUp", "camPitch", -1), ("ArrowDown", "camPitch", 1),
        ("ArrowLeft", "camYaw", -1), ("ArrowRight", "camYaw", 1),
    ]
}
fn edge_keys() -> Vec<(&'static str, &'static str)> {
    vec![
        ("KeyC", "cameraToggle"), ("KeyP", "pause"), ("Enter", "confirm"), ("KeyR", "restart"),
        ("Digit1", "preset1"), ("Digit2", "preset2"), ("Digit3", "preset3"), ("Digit4", "preset4"),
        ("KeyM", "muteToggle"), ("KeyF", "physicsToggle"), ("KeyO", "overlayToggle"),
        ("KeyL", "lensToggle"), ("KeyG", "gravToggle"), ("KeyE", "exportToggle"), ("F1", "panelToggle"),
    ]
}
fn valid_edge_action(action: &str) -> bool {
    edge_keys().iter().any(|(_, a)| *a == action)
}
fn default_keymap() -> Value {
    let mut axes = Map::new();
    for (code, axis, sign) in thrust_keys().into_iter().chain(cam_keys()) {
        axes.insert(code.into(), json!({"axis": axis, "sign": sign}));
    }
    let mut edges = Map::new();
    for (code, action) in edge_keys() {
        edges.insert(code.into(), json!(action));
    }
    json!({
        "version": KEYMAP_VERSION,
        "axes": Value::Object(axes),
        "brake": ["ShiftLeft", "ShiftRight"],
        "edges": Value::Object(edges),
    })
}
fn keymap_actions() -> Vec<Value> {
    let mut v = Vec::new();
    let defs: Vec<Value> = vec![
        json!({"id":"thrust-forward","label":"Vuelo: adelante","kind":"axis","code":"KeyW","axis":"thrustForward","sign":1}),
        json!({"id":"thrust-back","label":"Vuelo: atrás","kind":"axis","code":"KeyS","axis":"thrustForward","sign":-1}),
        json!({"id":"thrust-left","label":"Vuelo: izquierda","kind":"axis","code":"KeyA","axis":"thrustLeft","sign":1}),
        json!({"id":"thrust-right","label":"Vuelo: derecha","kind":"axis","code":"KeyD","axis":"thrustLeft","sign":-1}),
        json!({"id":"thrust-up","label":"Vuelo: arriba","kind":"axis","code":"Space","axis":"thrustUp","sign":1}),
        json!({"id":"thrust-down","label":"Vuelo: abajo","kind":"axis","code":"KeyX","axis":"thrustUp","sign":-1}),
        json!({"id":"brake","label":"Freno","kind":"brake","codes":["ShiftLeft","ShiftRight"]}),
        json!({"id":"cam-look-up","label":"Cámara: mirar arriba","kind":"axis","code":"ArrowUp","axis":"camPitch","sign":-1}),
        json!({"id":"cam-look-down","label":"Cámara: mirar abajo","kind":"axis","code":"ArrowDown","axis":"camPitch","sign":1}),
        json!({"id":"cam-look-left","label":"Cámara: girar a la izquierda","kind":"axis","code":"ArrowLeft","axis":"camYaw","sign":-1}),
        json!({"id":"cam-look-right","label":"Cámara: girar a la derecha","kind":"axis","code":"ArrowRight","axis":"camYaw","sign":1}),
        json!({"id":"camera-toggle","label":"Cambiar cámara (nave/libre)","kind":"edge","code":"KeyC","action":"cameraToggle"}),
        json!({"id":"pause","label":"Pausa","kind":"edge","code":"KeyP","action":"pause"}),
        json!({"id":"confirm","label":"Confirmar (tras captura)","kind":"edge","code":"Enter","action":"confirm"}),
        json!({"id":"restart","label":"Reiniciar","kind":"edge","code":"KeyR","action":"restart"}),
        json!({"id":"preset-1","label":"Preset órbita 1 (circular)","kind":"edge","code":"Digit1","action":"preset1"}),
        json!({"id":"preset-2","label":"Preset órbita 2 (elíptica)","kind":"edge","code":"Digit2","action":"preset2"}),
        json!({"id":"preset-3","label":"Preset órbita 3 (hiperbólica)","kind":"edge","code":"Digit3","action":"preset3"}),
        json!({"id":"preset-4","label":"Preset órbita 4 (caída radial)","kind":"edge","code":"Digit4","action":"preset4"}),
        json!({"id":"mute","label":"Silenciar audio","kind":"edge","code":"KeyM","action":"muteToggle"}),
        json!({"id":"physics-panel","label":"Panel de física","kind":"edge","code":"KeyF","action":"physicsToggle"}),
        json!({"id":"overlays","label":"Overlays geométricos","kind":"edge","code":"KeyO","action":"overlayToggle"}),
        json!({"id":"lens","label":"Cielo lensado/rectilíneo","kind":"edge","code":"KeyL","action":"lensToggle"}),
        json!({"id":"gravity","label":"Gravedad GR/newtoniana","kind":"edge","code":"KeyG","action":"gravToggle"}),
        json!({"id":"export","label":"Exportar estado","kind":"edge","code":"KeyE","action":"exportToggle"}),
        json!({"id":"panel","label":"Panel de control","kind":"edge","code":"F1","action":"panelToggle"}),
    ];
    v.extend(defs);
    v
}
fn keymap_constants() -> Value {
    let mut thrust = Map::new();
    for (c, a, s) in thrust_keys() { thrust.insert(c.into(), json!({"axis": a, "sign": s})); }
    let mut cam = Map::new();
    for (c, a, s) in cam_keys() { cam.insert(c.into(), json!({"axis": a, "sign": s})); }
    let mut edges = Map::new();
    for (c, a) in edge_keys() { edges.insert(c.into(), json!(a)); }
    json!({
        "KEYMAP_VERSION": KEYMAP_VERSION,
        "KEYMAP_STORAGE_KEY": "alone.keymap.v1",
        "THRUST_KEYS": Value::Object(thrust),
        "CAM_KEY_BINDINGS": Value::Object(cam),
        "BRAKE_KEYS": ["ShiftLeft", "ShiftRight"],
        "EDGE_KEYS": Value::Object(edges),
        "DEFAULT_KEYMAP": default_keymap(),
        "KEYMAP_ACTIONS": keymap_actions(),
    })
}
fn valid_code(v: &Value) -> bool {
    v.as_str().map(|s| !s.is_empty()).unwrap_or(false)
}
fn keymap_validate(map: &Value, where_: &str) -> Result<(), String> {
    let obj = match map.as_object() {
        Some(o) => o,
        None => return Err(format!("{where_}: keymap debe ser un objeto, recibido: {}", show(map))),
    };
    if obj.get("version").and_then(Value::as_i64) != Some(KEYMAP_VERSION) {
        return Err(format!("{where_}: version esperada {KEYMAP_VERSION}, recibida: {}", show(obj.get("version").unwrap_or(&Value::Null))));
    }
    for key in obj.keys() {
        if !["version", "axes", "brake", "edges"].contains(&key.as_str()) {
            return Err(format!("{where_}: clave desconocida '{key}'"));
        }
    }
    let axes = obj.get("axes").and_then(Value::as_object)
        .ok_or_else(|| format!("{where_}: axes debe ser un objeto"))?;
    for (code, b) in axes {
        if code.is_empty() { return Err(format!("{where_}: código de tecla vacío en axes")); }
        let bo = b.as_object().ok_or_else(|| format!("{where_}: binding inválido para '{code}': {}", b))?;
        let axis = bo.get("axis").and_then(Value::as_str).unwrap_or("");
        let sign = bo.get("sign").and_then(Value::as_i64).unwrap_or(0);
        if !AXES.contains(&axis) || !(sign == 1 || sign == -1) {
            return Err(format!("{where_}: binding inválido para '{code}': {}", b));
        }
    }
    let brake = obj.get("brake").and_then(Value::as_array)
        .ok_or_else(|| format!("{where_}: brake debe ser un array de códigos no vacíos"))?;
    for c in brake {
        if !valid_code(c) { return Err(format!("{where_}: brake debe ser un array de códigos no vacíos")); }
    }
    let edges = obj.get("edges").and_then(Value::as_object)
        .ok_or_else(|| format!("{where_}: edges debe ser un objeto"))?;
    for (code, action) in edges {
        if code.is_empty() || !action.as_str().map(valid_edge_action).unwrap_or(false) {
            return Err(format!("{where_}: edge inválido para '{code}': {}", show(action)));
        }
    }
    Ok(())
}
fn keymap_conflicts(map: &Value) -> Result<Value, String> {
    keymap_validate(map, "findConflicts")?;
    let obj = map.as_object().unwrap();
    let mut seen: Vec<(String, &'static str)> = Vec::new();
    let mut out: Vec<Value> = Vec::new();
    let mut note = |code: String, section: &'static str| {
        if let Some((_, prev)) = seen.iter().find(|(c, _)| *c == code) {
            out.push(json!({"code": code, "sections": [*prev, section]}));
        } else {
            seen.push((code, section));
        }
    };
    for code in obj["axes"].as_object().unwrap().keys() { note(code.clone(), "axes"); }
    for c in obj["brake"].as_array().unwrap() {
        note(c.as_str().unwrap().to_string(), "brake");
    }
    for code in obj["edges"].as_object().unwrap().keys() { note(code.clone(), "edges"); }
    Ok(Value::Array(out))
}
fn keymap_serialize(map: &Value) -> Result<Value, String> {
    keymap_validate(map, "serializeKeymap")?;
    let obj = map.as_object().unwrap();
    let axes = obj["axes"].as_object().unwrap();
    let edges = obj["edges"].as_object().unwrap();
    let mut axis_keys: Vec<&String> = axes.keys().collect();
    axis_keys.sort();
    let mut edge_keys_v: Vec<&String> = edges.keys().collect();
    edge_keys_v.sort();
    let mut brake: Vec<String> = obj["brake"].as_array().unwrap().iter().map(|v| v.as_str().unwrap().to_string()).collect();
    brake.sort();
    let axes_s = axis_keys.iter().map(|k| {
        let b = &axes[*k];
        let mut s = String::from(json_quote(k));
        s.push_str(":{\"axis\":");
        s.push_str(&json_quote(b["axis"].as_str().unwrap()));
        s.push_str(",\"sign\":");
        s.push_str(&b["sign"].as_i64().unwrap().to_string());
        s.push('}');
        s
    }).collect::<Vec<_>>().join(",");
    let brake_s = brake.iter().map(|s| json_quote(s)).collect::<Vec<_>>().join(",");
    let edges_s = edge_keys_v.iter().map(|k| {
        let mut s = String::from(json_quote(k));
        s.push(':');
        s.push_str(&json_quote(edges[*k].as_str().unwrap()));
        s
    }).collect::<Vec<_>>().join(",");
    let mut out = String::from("{\"version\":");
    out.push_str(&KEYMAP_VERSION.to_string());
    out.push_str(",\"axes\":{");
    out.push_str(&axes_s);
    out.push_str("},\"brake\":[");
    out.push_str(&brake_s);
    out.push_str("],\"edges\":{");
    out.push_str(&edges_s);
    out.push_str("}}");
    Ok(json!(out))
}
fn keymap_parse(json_str: &Value) -> Result<Value, String> {
    let raw = json_str.as_str().ok_or_else(|| format!("parseKeymap: se esperaba string, recibido: {}", show(json_str)))?;
    let data: Value = serde_json::from_str(raw).map_err(|e| format!("parseKeymap: JSON inválido: {e}"))?;
    let obj = data.as_object().ok_or_else(|| "parseKeymap: la raíz del JSON debe ser un objeto".to_string())?;
    for key in obj.keys() {
        if !["version", "axes", "brake", "edges"].contains(&key.as_str()) {
            return Err(format!("parseKeymap: clave desconocida '{key}'"));
        }
    }
    let axes_val = match obj.get("axes") {
        Some(Value::Object(a)) => {
            let mut axes = Map::new();
            for (c, b) in a {
                let mut bm = Map::new();
                if let Some(bo) = b.as_object() { for (k, v) in bo { bm.insert(k.clone(), v.clone()); } }
                axes.insert(c.clone(), Value::Object(bm));
            }
            Value::Object(axes)
        }
        Some(other) => other.clone(),
        None => Value::Null,
    };
    let brake = match obj.get("brake") {
        Some(Value::Array(a)) => Value::Array(a.clone()),
        Some(other) => other.clone(),
        None => Value::Null,
    };
    let edges = match obj.get("edges") {
        Some(Value::Object(e)) => Value::Object(e.clone()),
        Some(other) => other.clone(),
        None => Value::Null,
    };
    let map = json!({"version": obj.get("version").cloned().unwrap_or(Value::Null), "axes": axes_val, "brake": brake, "edges": edges});
    keymap_validate(&map, "parseKeymap")?;
    Ok(map)
}
fn keymap_remap(map: &Value, action_id: &Value, code: &Value) -> Result<Value, String> {
    keymap_validate(map, "remapBinding")?;
    let aid = action_id.as_str().filter(|s| !s.is_empty())
        .ok_or_else(|| format!("remapBinding: actionId debe ser string no vacío, recibido: {}", show(action_id)))?;
    let c = code.as_str().filter(|s| !s.is_empty())
        .ok_or_else(|| format!("remapBinding: code debe ser string no vacío, recibido: {}", show(code)))?;
    let actions = keymap_actions();
    let action = actions.iter().find(|a| a["id"].as_str() == Some(aid))
        .ok_or_else(|| format!("remapBinding: acción desconocida '{aid}'"))?;
    let obj = map.as_object().unwrap();
    let mut axes: Map<String, Value> = obj["axes"].as_object().unwrap().clone();
    let mut edges: Map<String, Value> = obj["edges"].as_object().unwrap().clone();
    let mut brake: Vec<Value> = obj["brake"].as_array().unwrap().clone();
    let kind = action["kind"].as_str().unwrap();
    if kind == "axis" {
        let axis = action["axis"].as_str().unwrap();
        let sign = action["sign"].as_i64().unwrap();
        let keys: Vec<String> = axes.keys().cloned().collect();
        for k in keys {
            let b = &axes[&k];
            if (b["axis"].as_str() == Some(axis) && b["sign"].as_i64() == Some(sign)) || k == c {
                axes.remove(&k);
            }
        }
        axes.insert(c.to_string(), json!({"axis": axis, "sign": sign}));
    } else if kind == "brake" {
        brake = vec![json!(c)];
    } else {
        let act = action["action"].as_str().unwrap();
        let keys: Vec<String> = edges.keys().cloned().collect();
        for k in keys {
            if edges[&k].as_str() == Some(act) || k == c { edges.remove(&k); }
        }
        edges.insert(c.to_string(), json!(act));
    }
    let next = json!({"version": KEYMAP_VERSION, "axes": Value::Object(axes), "brake": Value::Array(brake), "edges": Value::Object(edges)});
    keymap_validate(&next, "remapBinding")?;
    let conflicts = keymap_conflicts(&next)?;
    if !conflicts.as_array().unwrap().is_empty() {
        let mut parts = Vec::new();
        for cf in conflicts.as_array().unwrap() {
            let sections: Vec<String> = cf["sections"].as_array().unwrap().iter().map(|s| s.as_str().unwrap().to_string()).collect();
            parts.push(format!("{} ({})", cf["code"].as_str().unwrap(), sections.join("/")));
        }
        return Err(format!("remapBinding: conflicto al reasignar '{aid}' a '{c}': {}", parts.join("; ")));
    }
    Ok(next)
}

// ---------------- settings.js ----------------
fn quality_ids(cfg: &Value) -> Vec<String> {
    cfg["qualityPresets"].as_array().map(|arr| arr.iter().filter_map(|p| p["id"].as_str().map(String::from)).collect()).unwrap_or_default()
}
fn settings_constants(args: &Value) -> Result<Value, String> {
    let cfg = &args["cfg"];
    let cfg = if cfg.is_null() { &args["config"] } else { cfg };
    let spin = cfg["defaultSpin"].as_f64().unwrap_or(0.0);
    let mass = cfg["defaultMass"].as_f64().unwrap_or(1.0);
    Ok(json!({
        "SETTINGS_VERSION": 1,
        "SETTINGS_STORAGE_KEY": "alone.settings.v1",
        "BH_MODELS": ["schwarzschild", "kerr"],
        "DEFAULT_SETTINGS": {
            "version": 1,
            "bhModel": "schwarzschild",
            "spin": spin,
            "massSun": mass,
            "quality": "media",
            "toggles": {"lens": true, "grav": true, "overlays": false},
        }
    }))
}
fn settings_validate(s: &Value, where_: &str, cfg: &Value) -> Result<(), String> {
    let obj = match s.as_object() {
        Some(o) => o,
        None => return Err(format!("{where_}: settings debe ser un objeto, recibido: {}", show(s))),
    };
    if obj.get("version").and_then(Value::as_i64) != Some(1) {
        return Err(format!("{where_}: version esperada 1, recibida: {}", show(obj.get("version").unwrap_or(&Value::Null))));
    }
    let allowed = ["version", "bhModel", "spin", "massSun", "quality", "toggles"];
    for key in obj.keys() {
        if !allowed.contains(&key.as_str()) { return Err(format!("{where_}: clave desconocida '{key}'")); }
    }
    for key in allowed {
        if !obj.contains_key(key) { return Err(format!("{where_}: falta la clave '{key}'")); }
    }
    let bh = obj["bhModel"].as_str().unwrap_or("");
    if bh != "schwarzschild" && bh != "kerr" {
        return Err(format!("{where_}: bhModel inválido '{}' (esperado schwarzschild|kerr)", show(&obj["bhModel"])));
    }
    let max_spin = cfg["maxSpin"].as_f64().unwrap_or(0.999);
    let spin = obj["spin"].as_f64().ok_or_else(|| format!("{where_}: spin debe ser finito en [0, {max_spin}], recibido: {}", show(&obj["spin"])))?;
    if !spin.is_finite() || spin < 0.0 || spin > max_spin {
        return Err(format!("{where_}: spin debe ser finito en [0, {max_spin}], recibido: {}", show(&obj["spin"])));
    }
    if bh == "schwarzschild" && spin != 0.0 {
        return Err(format!("{where_}: bhModel 'schwarzschild' exige spin === 0, recibido: {}", show(&obj["spin"])));
    }
    let mass = obj["massSun"].as_f64().ok_or_else(|| format!("{where_}: massSun debe ser finito y > 0, recibido: {}", show(&obj["massSun"])))?;
    if !mass.is_finite() || mass <= 0.0 {
        return Err(format!("{where_}: massSun debe ser finito y > 0, recibido: {}", show(&obj["massSun"])));
    }
    let qids = quality_ids(cfg);
    let q = obj["quality"].as_str().unwrap_or("");
    if !qids.iter().any(|x| x == q) {
        return Err(format!("{where_}: quality inválido '{}' (esperado {})", show(&obj["quality"]), qids.join("|")));
    }
    let toggles = obj["toggles"].as_object().ok_or_else(|| format!("{where_}: toggles debe ser un objeto"))?;
    for (k, v) in toggles {
        if !["lens", "grav", "overlays"].contains(&k.as_str()) {
            return Err(format!("{where_}: toggle desconocido '{k}' (esperados lens|grav|overlays)"));
        }
        if !v.is_boolean() {
            return Err(format!("{where_}: toggles.{k} debe ser booleano, recibido: {}", show(v)));
        }
    }
    for k in ["lens", "grav", "overlays"] {
        if !toggles.contains_key(k) { return Err(format!("{where_}: falta toggles.{k}")); }
    }
    Ok(())
}
fn settings_quality(id: &Value, cfg: &Value) -> Result<Value, String> {
    let id_s = id.as_str().unwrap_or("");
    let arr = cfg["qualityPresets"].as_array().ok_or_else(|| "qualityPresetById: cfg inválido".to_string())?;
    for p in arr {
        if p["id"].as_str() == Some(id_s) {
            return Ok(json!({"id": p["id"], "label": p["label"], "steps": p["steps"], "aa": p["aa"]}));
        }
    }
    Err(format!("qualityPresetById: id desconocido '{}'", show(id)))
}
fn settings_serialize(s: &Value, cfg: &Value) -> Result<Value, String> {
    settings_validate(s, "serializeSettings", cfg)?;
    let o = s.as_object().unwrap();
    let toggles = o["toggles"].as_object().unwrap();
    let spin = js_num(o["spin"].as_f64().unwrap());
    let mass = js_num(o["massSun"].as_f64().unwrap());
    let out = format!(
        "{{\"version\":1,\"bhModel\":{},\"spin\":{spin},\"massSun\":{mass},\"quality\":{},\"toggles\":{{\"lens\":{},\"grav\":{},\"overlays\":{}}}}}",
        json_quote(o["bhModel"].as_str().unwrap()),
        json_quote(o["quality"].as_str().unwrap()),
        toggles["lens"].as_bool().unwrap(),
        toggles["grav"].as_bool().unwrap(),
        toggles["overlays"].as_bool().unwrap(),
    );
    Ok(json!(out))
}
fn settings_parse(raw: &Value, cfg: &Value) -> Result<Value, String> {
    let raw_s = raw.as_str().ok_or_else(|| format!("parseSettings: se esperaba string, recibido: {}", show(raw)))?;
    let data: Value = serde_json::from_str(raw_s).map_err(|e| format!("parseSettings: JSON inválido: {e}"))?;
    let obj = data.as_object().ok_or_else(|| "parseSettings: la raíz del JSON debe ser un objeto".to_string())?;
    for key in obj.keys() {
        if !["version", "bhModel", "spin", "massSun", "quality", "toggles"].contains(&key.as_str()) {
            return Err(format!("parseSettings: clave desconocida '{key}'"));
        }
    }
    let toggles = if let Some(Value::Object(t)) = obj.get("toggles") {
        Value::Object(t.clone())
    } else {
        obj.get("toggles").cloned().unwrap_or(Value::Null)
    };
    let s = json!({
        "version": obj.get("version").cloned().unwrap_or(Value::Null),
        "bhModel": obj.get("bhModel").cloned().unwrap_or(Value::Null),
        "spin": obj.get("spin").cloned().unwrap_or(Value::Null),
        "massSun": obj.get("massSun").cloned().unwrap_or(Value::Null),
        "quality": obj.get("quality").cloned().unwrap_or(Value::Null),
        "toggles": toggles,
    });
    settings_validate(&s, "parseSettings", cfg)?;
    Ok(s)
}

// ---------------- panel.js ----------------
fn panel_constants(cfg: &Value) -> Value {
    let max_spin = cfg["maxSpin"].as_f64().unwrap_or(0.999);
    let max_label = format!("{} — tope", js_num(max_spin));
    json!({
        "PANEL_TABS": ["controles", "instrucciones", "parametros"],
        "PANEL_TAB_LABELS": {"controles": "Controles", "instrucciones": "Instrucciones", "parametros": "Parámetros"},
        "SPIN_PRESETS": [
            {"value": 0, "label": "0 — Schwarzschild"},
            {"value": 0.5, "label": "0.5"},
            {"value": 0.9, "label": "0.9"},
            {"value": 0.998, "label": "0.998 — Thorne"},
            {"value": max_spin, "label": max_label}
        ]
    })
}
fn key_name_str(code: &str) -> String {
    match code {
        "Space" => "Espacio".into(), "ShiftLeft" => "Mayús izq.".into(), "ShiftRight" => "Mayús der.".into(),
        "ControlLeft" => "Ctrl izq.".into(), "ControlRight" => "Ctrl der.".into(),
        "AltLeft" => "Alt izq.".into(), "AltRight" => "Alt der.".into(),
        "Enter" => "Intro".into(), "Escape" => "Esc".into(), "Tab" => "Tab".into(), "Backspace" => "Retroceso".into(),
        "ArrowUp" => "↑".into(), "ArrowDown" => "↓".into(), "ArrowLeft" => "←".into(), "ArrowRight" => "→".into(),
        _ => {
            if let Some(rest) = code.strip_prefix("Key") {
                if rest.len() == 1 && rest.as_bytes()[0].is_ascii_uppercase() { return rest.into(); }
            }
            if let Some(rest) = code.strip_prefix("Digit") {
                if rest.len() == 1 && rest.as_bytes()[0].is_ascii_digit() { return rest.into(); }
            }
            if let Some(rest) = code.strip_prefix('F') {
                if let Ok(n) = rest.parse::<u32>() { if (1..=12).contains(&n) && rest == n.to_string() { return format!("F{n}"); } }
            }
            for prefix in ["Key", "Digit", "Arrow", "Numpad"] {
                if let Some(rest) = code.strip_prefix(prefix) {
                    if !rest.is_empty() { return rest.into(); }
                }
            }
            code.into()
        }
    }
}
fn panel_key_name(code: &Value) -> Result<Value, String> {
    let c = code.as_str().filter(|s| !s.is_empty())
        .ok_or_else(|| format!("keyName: code debe ser string no vacío, recibido: {}", show(code)))?;
    Ok(json!(key_name_str(c)))
}
fn instruction_sections() -> Vec<Value> {
    vec![
        json!({"id":"mision","title":"Misión","body":"Pilota una sonda en órbita alrededor de un agujero negro. Ajusta tu trayectoria con los propulsores, administra el combustible y observa el lensaje gravitatorio y el disco de acreción sin cruzar el horizonte de sucesos. Los presets 1–4 colocan órbitas de ejemplo (circular, elíptica, hiperbólica y caída radial)."}),
        json!({"id":"camaras","title":"Cámaras: nave y libre","body":"Dos modos de cámara. NAVE (ship): la cámara persigue y apunta a la sonda y los controles vuelan la nave. LIBRE (free): la cámara se mueve de forma independiente con el ratón y las flechas; la sonda sale de la ecuación (queda congelada) hasta que vuelves al modo nave. Conmuta con la tecla de cambiar cámara."}),
        json!({"id":"toggles","title":"Comparaciones y capas","body":"Alterna cielo lensado vs rectilíneo, gravedad relativista vs newtoniana, overlays geométricos (horizonte, ISCO, esfera de fotones), el panel de física con telemetría, exporta el estado y silencia el audio. Tras una captura puedes confirmar para reiniciar con otra semilla o reiniciar la misma órbita."}),
        json!({"id":"unidades","title":"Unidades","body":"El interior integra en unidades geométricas (G = c = 1) con masa M = 1. El display convierte a km y segundos según la masa de display (1 M☉ por defecto): distancias en radios Schwarzschild r_s (r_s = 2M; ≈ 2.95 km por masa solar) y en unidades de M; duraciones en segundos de trayectoria (GM/c³). El horizonte de Schwarzschild está en r = 2M y el ISCO en 6M."}),
    ]
}
fn instructions_value() -> Value { Value::Array(instruction_sections()) }
fn action_category(id: &str) -> &'static str {
    if id.starts_with("thrust") || id == "brake" { "vuelo" } else if id.starts_with("cam-") { "camara" } else { "ui" }
}
fn panel_controls(map: &Value, _unused: bool) -> Result<Value, String> {
    keymap_validate(map, "buildControlsTable")?;
    let obj = map.as_object().unwrap();
    let mut rows = Vec::new();
    for action in keymap_actions() {
        let id = action["id"].as_str().unwrap();
        let kind = action["kind"].as_str().unwrap();
        let mut codes: Vec<String> = Vec::new();
        if kind == "axis" {
            let axis = action["axis"].as_str().unwrap();
            let sign = action["sign"].as_i64().unwrap();
            for (c, b) in obj["axes"].as_object().unwrap() {
                if b["axis"].as_str() == Some(axis) && b["sign"].as_i64() == Some(sign) { codes.push(c.clone()); }
            }
        } else if kind == "brake" {
            for c in obj["brake"].as_array().unwrap() { codes.push(c.as_str().unwrap().to_string()); }
        } else {
            let act = action["action"].as_str().unwrap();
            for (c, a) in obj["edges"].as_object().unwrap() {
                if a.as_str() == Some(act) { codes.push(c.clone()); }
            }
        }
        codes.sort();
        let keys = if codes.is_empty() { "—".to_string() } else { codes.iter().map(|c| key_name_str(c)).collect::<Vec<_>>().join(" / ") };
        rows.push(json!({
            "id": id, "label": action["label"], "category": action_category(id),
            "kind": kind, "keys": keys, "bound": !codes.is_empty()
        }));
    }
    Ok(Value::Array(rows))
}
fn panel_params(settings: &Value, cfg: &Value) -> Result<Value, String> {
    settings_validate(settings, "buildParamsPanel", cfg)?;
    let s = settings.as_object().unwrap();
    let max_spin = cfg["maxSpin"].as_f64().unwrap_or(0.999);
    let models = vec![
        json!({"id": "schwarzschild", "label": "Schwarzschild (a* = 0)"}),
        json!({"id": "kerr", "label": "Kerr (a* > 0)"}),
    ];
    let spin_presets = panel_constants(cfg)["SPIN_PRESETS"].clone();
    let mut masses = Vec::new();
    if let Some(arr) = cfg["masses"].as_array() {
        for p in arr {
            masses.push(json!({"id": p["id"], "label": p["label"], "mSolar": p["mSolar"], "distKpc": p["distKpc"]}));
        }
    }
    let mut qualities = Vec::new();
    if let Some(arr) = cfg["qualityPresets"].as_array() {
        for p in arr {
            qualities.push(json!({"id": p["id"], "label": p["label"], "steps": p["steps"], "aa": p["aa"]}));
        }
    }
    let qid = s["quality"].as_str().unwrap();
    let q = cfg["qualityPresets"].as_array().unwrap().iter().find(|p| p["id"].as_str() == Some(qid)).unwrap();
    let model_label = if s["bhModel"].as_str() == Some("kerr") { "Kerr (a* > 0)" } else { "Schwarzschild (a* = 0)" };
    let snapshot = format!(
        "Modelo: {model_label} · a* = {} · masa de display: {} M☉ · calidad: {} ({} pasos, SSAA {})",
        js_num(s["spin"].as_f64().unwrap()), js_num(s["massSun"].as_f64().unwrap()),
        q["label"].as_str().unwrap(), js_num(q["steps"].as_f64().unwrap()), js_num(q["aa"].as_f64().unwrap())
    );
    Ok(json!({
        "models": models,
        "spin": {"presets": spin_presets, "min": 0, "max": max_spin, "step": 0.001, "value": s["spin"]},
        "masses": masses,
        "qualities": qualities,
        "values": {"bhModel": s["bhModel"], "spin": s["spin"], "massSun": s["massSun"], "quality": s["quality"]},
        "snapshot": snapshot
    }))
}
fn panel_apply_param(settings: &Value, id: &Value, value: &Value, cfg: &Value) -> Result<Value, String> {
    settings_validate(settings, "applyParam", cfg)?;
    let max_spin = cfg["maxSpin"].as_f64().unwrap_or(0.999);
    let id_s = id.as_str().unwrap_or("");
    let mut next = settings.as_object().unwrap().clone();
    match id_s {
        "bhModel" => {
            let v = value.as_str().unwrap_or("");
            if v != "schwarzschild" && v != "kerr" {
                return Err(format!("applyParam: bhModel inválido '{}' (esperado schwarzschild|kerr)", show(value)));
            }
            next.insert("bhModel".into(), json!(v));
            if v == "schwarzschild" { next.insert("spin".into(), json!(0.0)); }
        }
        "spin" => {
            let v = value.as_f64().ok_or_else(|| format!("applyParam: spin debe ser número finito, recibido: {}", show(value)))?;
            if !v.is_finite() { return Err(format!("applyParam: spin debe ser número finito, recibido: {}", show(value))); }
            let clamped = v.max(0.0).min(max_spin);
            let spin = (clamped * 1000.0).round() / 1000.0;
            next.insert("spin".into(), json!(spin));
            if spin > 0.0 && settings["bhModel"].as_str() == Some("schwarzschild") {
                next.insert("bhModel".into(), json!("kerr"));
            }
        }
        "massSun" => {
            let v = value.as_f64();
            let ok = v.map(|x| x.is_finite() && x > 0.0).unwrap_or(false);
            if !ok { return Err(format!("applyParam: massSun debe ser número finito > 0, recibido: {}", show(value))); }
            next.insert("massSun".into(), json!(v.unwrap()));
        }
        "quality" => {
            let qids = quality_ids(cfg);
            let v = value.as_str().unwrap_or("");
            if !qids.iter().any(|x| x == v) {
                return Err(format!("applyParam: quality inválido '{}' (esperado {})", show(value), qids.join("|")));
            }
            next.insert("quality".into(), json!(v));
        }
        _ => return Err(format!("applyParam: parámetro desconocido '{}' (esperado bhModel|spin|massSun|quality)", show(id))),
    }
    let result = Value::Object(next);
    settings_validate(&result, "applyParam", cfg)?;
    Ok(result)
}

// ---------------- input.js ----------------
fn input_validate_code(code: &Value) -> Result<Value, String> {
    let c = code.as_str().filter(|s| !s.is_empty())
        .ok_or_else(|| format!("keyPress/keyRelease: code debe ser string no vacío, recibido: {}", show(code)))?;
    Ok(json!(c))
}
fn input_validate_number(value: &Value) -> Result<Value, String> {
    let x = value.as_f64().filter(|v| v.is_finite())
        .ok_or_else(|| format!("mouseMove: dx/dy deben finitos, recibidos: {}", show(value)))?;
    Ok(json!(x))
}
fn input_validate_press(button: &Value, pressed: &Value) -> Result<Value, String> {
    let b = button.as_f64().filter(|x| x.is_finite() && *x >= 0.0 && x.fract() == 0.0)
        .ok_or_else(|| format!("mousePress: button debe ser entero ≥ 0, recibido: {}", show(button)))?;
    if !pressed.is_boolean() {
        return Err(format!("mousePress: pressed debe ser booleano, recibido: {}", show(pressed)));
    }
    Ok(json!({"button": b, "pressed": pressed}))
}
fn input_edge_action(code: &Value, edges: &Value) -> Result<Value, String> {
    let c = input_validate_code(code)?;
    let edges_obj = as_obj(edges, "input.validateEdge")?;
    if let Some(action) = edges_obj.get(c.as_str().unwrap()) { Ok(action.clone()) } else { Ok(Value::Null) }
}
fn clamp11(x: f64) -> f64 { x.max(-1.0).min(1.0) }
fn input_build_frame(args: &Value) -> Result<Value, String> {
    let held = args["heldKeys"].as_array().cloned().unwrap_or_default();
    let pending = args["pendingEdges"].as_array().cloned().unwrap_or_default();
    let buttons = args["mouseButtons"].as_array().cloned().unwrap_or_default();
    let map = &args["map"];
    let axes = map["axes"].as_object().ok_or_else(|| "buildFrame: input.map inválido (use createInput)".to_string())?;
    let mut levels = [0.0f64; 5];
    let axis_idx = |axis: &str| -> Option<usize> { AXES.iter().position(|a| *a == axis) };
    for hv in &held {
        if let Some(code) = hv.as_str() {
            if let Some(binding) = axes.get(code) {
                if let Some(axis) = binding["axis"].as_str() {
                    if let Some(i) = axis_idx(axis) { levels[i] += binding["sign"].as_f64().unwrap_or(0.0); }
                }
            }
        }
    }
    let brake_codes: Vec<String> = map["brake"].as_array().map(|a| a.iter().filter_map(|v| v.as_str().map(String::from)).collect()).unwrap_or_default();
    let mut brake = 0;
    for c in &brake_codes {
        if held.iter().any(|h| h.as_str() == Some(c.as_str())) { brake = 1; break; }
    }
    let has_edge = |act: &str| pending.iter().any(|p| p.as_str() == Some(act));
    let preset = if has_edge("preset4") { 4 } else if has_edge("preset3") { 3 } else if has_edge("preset2") { 2 } else if has_edge("preset1") { 1 } else { 0 };
    let mut bnums: Vec<i64> = buttons.iter().filter_map(|v| v.as_f64().map(|x| x as i64)).collect();
    bnums.sort();
    Ok(json!({
        "thrustForward": clamp11(levels[0]),
        "thrustLeft": clamp11(levels[1]),
        "thrustUp": clamp11(levels[2]),
        "camYaw": clamp11(levels[3]),
        "camPitch": clamp11(levels[4]),
        "brake": brake,
        "cameraToggle": has_edge("cameraToggle"),
        "pause": has_edge("pause"),
        "confirm": has_edge("confirm"),
        "restart": has_edge("restart"),
        "muteToggle": has_edge("muteToggle"),
        "physicsToggle": has_edge("physicsToggle"),
        "overlayToggle": has_edge("overlayToggle"),
        "lensToggle": has_edge("lensToggle"),
        "gravToggle": has_edge("gravToggle"),
        "exportToggle": has_edge("exportToggle"),
        "panelToggle": has_edge("panelToggle"),
        "preset": preset,
        "mouseDX": args["mouseDX"].as_f64().unwrap_or(0.0),
        "mouseDY": args["mouseDY"].as_f64().unwrap_or(0.0),
        "mouseButtons": bnums,
    }))
}
fn input_to_ship(frame: &Value) -> Result<Value, String> {
    let obj = frame.as_object().ok_or_else(|| format!("toShipCommands: frame inválido, recibido: {}", show(frame)))?;
    let num = |k: &str| obj.get(k).and_then(Value::as_f64).unwrap_or(0.0);
    Ok(json!({
        "thrustForward": num("thrustForward"),
        "thrustLeft": num("thrustLeft"),
        "thrustUp": num("thrustUp"),
        "brake": num("brake"),
    }))
}
