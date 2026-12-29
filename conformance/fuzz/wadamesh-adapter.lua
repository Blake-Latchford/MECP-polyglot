-- Harness adapter for wadamesh MECP app 1.3 (deploy/apps/mecp/1.3/mecp.lua). Reads
-- values the way wadamesh's own scripts/lua-harness mecp_conformance scenario does:
-- decode()'s parse() and claim_values() upvalues, words mapped back to values.
--
--   lua5.4 wadamesh-adapter.lua <path/to/mecp.lua>
--   stdin: <id>\t<hex utf-8 input>     stdout: one JSON record per line
local path = assert(arg[1], "usage: wadamesh-adapter.lua <mecp.lua>")

local nop = function() end
local stub = setmetatable({}, { __index = function() return nop end })
wada = { ui = setmetatable({ colors = {} }, { __index = function() return nop end }),
         sys = stub, mesh = stub, store = stub }
local app = assert(loadfile(path))()

local function upvalue(fn, wanted)
  for i = 1, 255 do
    local name, value = debug.getupvalue(fn, i)
    if not name then break end
    if name == wanted then return value end
  end
  error(wanted .. " not found")
end
local decode = upvalue(app.on_message, "decode")
local parse = upvalue(decode, "parse")
local claim_values = upvalue(upvalue(decode, "with_words"), "claim_values")

local function q(s)
  return '"' .. s:gsub('[%c"\\]', function(c)
    return c == '"' and '\\"' or c == "\\" and "\\\\" or string.format("\\u%04x", c:byte())
  end) .. '"'
end

local function record(text)
  local sev, codes, freetext = parse(text)
  if not sev then return '{"valid":false}' end
  local pax, time, gps = "null", "null", "null"
  for _, value in ipairs(freetext and claim_values(freetext, codes) or {}) do
    local words = value.words
    local n = words:match("^(%d+) people$")
    if n and pax == "null" then pax = n end
    local t = words:match("^at (%d%d:%d%d)$")
    if t and time == "null" then time = q(t) end
    local lat, lon = words:match("^at (.-), ?(.*)$")
    if lat and gps == "null" and tonumber(lat) and tonumber(lon) then
      gps = string.format('{"lat":%.17g,"lon":%.17g}', tonumber(lat), tonumber(lon))
    end
  end
  local quoted = {}
  for i, c in ipairs(codes) do quoted[i] = q(c) end
  return string.format('{"valid":true,"severity":%d,"codes":[%s],"pax":%s,"gps":%s,"timestamp":%s}',
                       sev, table.concat(quoted, ","), pax, gps, time)
end

for line in io.lines() do
  local id, hex = line:match("^([^\t]+)\t(%x*)$")
  if id then
    local text = hex:gsub("%x%x", function(h) return string.char(tonumber(h, 16)) end)
    local ok, rec = pcall(record, text)
    io.write('{"id":', q(id), ",", ok and ('"result":' .. rec) or ('"error":' .. q(tostring(rec))), "}\n")
  end
end
