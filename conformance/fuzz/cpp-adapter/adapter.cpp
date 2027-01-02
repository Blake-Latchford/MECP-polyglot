/* Fuzz adapter for mecp-cpp (Blake-Latchford/mecp-cpp), built against a snapshot of its main.
 *
 *   adapter decode   stdin: <id>\t<hex UTF-8 input>
 *   adapter encode   stdin: <id>, then \t<field>=<value> for each field given: severity, pax and
 *                    duration as JSON numbers, gps as <lat>,<lon>, codes as comma-separated hex
 *                    UTF-8, other strings as hex UTF-8
 *   stdout: one {"id": ..., "result": ...} per line
 *
 * A value the typed API can't hold (a fractional or out-of-range number, a severity past 255)
 * is a refusal, as refusing in a setter counts the same as refusing in encode(). A string
 * holding NUL is skipped: the setters read NUL-terminated strings, so it can't be given whole. */
#include "mecp.h"

#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <string>
#include <vector>

namespace {

std::string from_hex(const std::string &hex) {
  std::string out;
  for (size_t index = 0; index + 1 < hex.size(); index += 2)
    out.push_back(static_cast<char>(std::strtol(hex.substr(index, 2).c_str(), nullptr, 16)));
  return out;
}

std::vector<std::string> split(const std::string &text, char separator) {
  std::vector<std::string> parts;
  size_t start = 0;
  for (size_t end = text.find(separator); end != std::string::npos; end = text.find(separator, start)) {
    parts.push_back(text.substr(start, end - start));
    start = end + 1;
  }
  parts.push_back(text.substr(start));
  return parts;
}

std::string json_string(const std::string &text) {
  std::string out = "\"";
  for (unsigned char character : text) {
    if (character == '"' || character == '\\') {
      out += '\\';
      out += static_cast<char>(character);
    } else if (character < 0x20) {
      char escaped[8];
      std::snprintf(escaped, sizeof escaped, "\\u%04x", character);
      out += escaped;
    } else {
      out += static_cast<char>(character);
    }
  }
  return out + "\"";
}

std::string optional_string(const char *text) { return *text ? json_string(text) : "null"; }

std::string decode_result(const std::string &input) {
  // decode() reads a NUL-terminated string, so an input holding NUL can't be given whole.
  if (input.find('\0') != std::string::npos) return "{\"skip\":\"input contains NUL\"}";
  mecp::Message message;
  if (!mecp::Message::decode(input.c_str(), message)) return "{\"valid\":false}";
  std::string codes;
  for (size_t index = 0; index < message.code_count(); index++) {
    char code[8];
    std::snprintf(code, sizeof code, "%c%02u", message.code(index).category,
                  static_cast<unsigned>(message.code(index).number));
    codes += (index ? "," : "") + json_string(code);
  }
  std::string gps = "null";
  if (message.has_gps()) {
    char position[64];
    std::snprintf(position, sizeof position, "{\"lat\":%.6f,\"lon\":%.6f}", message.lat_e6() / 1e6,
                  message.lon_e6() / 1e6);
    gps = position;
  }
  std::string timestamp = "null";
  if (message.has_timestamp()) {
    char clock[16];
    long minutes = static_cast<long>(message.timestamp().count());
    std::snprintf(clock, sizeof clock, "\"%02ld:%02ld\"", minutes / 60, minutes % 60);
    timestamp = clock;
  }
  long duration = static_cast<long>(message.duration().count());
  return "{\"valid\":true,\"severity\":" + std::to_string(static_cast<int>(message.severity())) +
         ",\"codes\":[" + codes + "],\"truncated\":" + (message.truncated() ? "true" : "false") +
         ",\"appDesignator\":" + optional_string(message.app_designator()) + ",\"gps\":" + gps +
         ",\"timestamp\":" + timestamp + ",\"language\":" + optional_string(message.language()) +
         ",\"callsign\":" + optional_string(message.callsign()) +
         ",\"reference\":" + optional_string(message.reference()) +
         ",\"pax\":" + (message.pax() ? std::to_string(message.pax()) : "null") +
         ",\"duration\":" + (duration ? std::to_string(duration) : "null") + "}";
}

/* The integer a JSON number stands for, if it is whole and within [low, high]. */
bool whole_number(const std::string &text, double low, double high, long long &value) {
  char *end = nullptr;
  double number = std::strtod(text.c_str(), &end);
  if (end == text.c_str() || *end || std::floor(number) != number || number < low || number > high) return false;
  value = static_cast<long long>(number);
  return true;
}

/* Minutes since midnight from the forms encode() takes: HH:MM, HHMM, either after '@'. Range
 * checks are left to the library. */
bool clock_minutes(std::string text, long long &minutes) {
  if (!text.empty() && text[0] == '@') text.erase(0, 1);
  std::string digits;
  for (char character : text)
    if (character != ':') digits += character;
  if ((text.size() != 5 || text[2] != ':') && (text.size() != 4 || digits.size() != 4)) return false;
  if (digits.size() != 4 || digits.find_first_not_of("0123456789") != std::string::npos) return false;
  minutes = std::stoll(digits.substr(0, 2)) * 60 + std::stoll(digits.substr(2));
  return true;
}

std::string encode_result(const std::vector<std::string> &fields) {
  for (const std::string &field : fields) {
    std::string name = field.substr(0, field.find('='));
    std::string value = field.substr(field.find('=') + 1);
    bool hex = name != "severity" && name != "pax" && name != "duration" && name != "gps";
    for (const std::string &part : split(value, ','))
      if (hex && from_hex(name == "codes" ? part : value).find('\0') != std::string::npos)
        return "{\"skip\":\"a string contains NUL\"}";
  }
  mecp::Builder builder;
  bool representable = true;
  for (const std::string &field : fields) {
    size_t equals = field.find('=');
    std::string name = field.substr(0, equals);
    std::string value = field.substr(equals + 1);
    long long number = 0;
    if (name == "severity") {
      if ((representable = representable && whole_number(value, 0, 255, number)))
        builder.set_severity(static_cast<mecp::Severity>(number));
    } else if (name == "codes") {
      for (const std::string &code : split(value, ','))
        if (!value.empty()) builder.add_code(from_hex(code).c_str());
    } else if (name == "freetext") {
      builder.set_tail(from_hex(value).c_str());
    } else if (name == "appDesignator") {
      builder.set_app_designator(from_hex(value).c_str());
    } else if (name == "gps") {
      std::vector<std::string> position = split(value, ',');
      builder.set_gps(mecp::Latitude::from_degrees(std::strtod(position[0].c_str(), nullptr)),
                      mecp::Longitude::from_degrees(std::strtod(position[1].c_str(), nullptr)));
    } else if (name == "timestamp") {
      if ((representable = representable && clock_minutes(from_hex(value), number)))
        builder.set_timestamp(std::chrono::minutes(number));
    } else if (name == "language") {
      builder.set_language(from_hex(value).c_str());
    } else if (name == "callsign") {
      builder.set_callsign(from_hex(value).c_str());
    } else if (name == "reference") {
      builder.set_reference(from_hex(value).c_str());
    } else if (name == "pax") {
      if ((representable = representable && whole_number(value, INT32_MIN, INT32_MAX, number)))
        builder.set_pax(static_cast<int32_t>(number));
    } else if (name == "duration") {
      if ((representable = representable && whole_number(value, -9.2e18, 9.2e18, number)))
        builder.set_duration(std::chrono::minutes(number));
    }
  }
  char buffer[mecp::max_bytes + 1] = {};
  if (!representable || builder.encode(buffer, sizeof buffer) != mecp::EncodeResult::encoded)
    return "{\"canonical\":null}";
  return "{\"canonical\":" + json_string(buffer) + "}";
}

} // namespace

int main(int argc, char **argv) {
  std::string mode = argc > 1 ? argv[1] : "";
  if (mode != "decode" && mode != "encode") {
    std::fprintf(stderr, "usage: adapter decode|encode < lines\n");
    return 2;
  }
  std::string line;
  while (std::getline(std::cin, line)) {
    if (line.empty()) continue;
    std::vector<std::string> parts = split(line, '\t');
    std::string id = parts[0];
    std::string result = mode == "decode" ? decode_result(from_hex(parts.size() > 1 ? parts[1] : ""))
                                          : encode_result(std::vector<std::string>(parts.begin() + 1, parts.end()));
    std::cout << "{\"id\":" << json_string(id) << ",\"result\":" << result << "}\n";
  }
  return 0;
}
