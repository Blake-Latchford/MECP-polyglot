// Harness adapter for the mecp-org/mecp-dart codec.
//
//   adapter [decode]  stdin: `<id>\t<hex utf-8 input>`
//   adapter encode    stdin: `<id>`, then `\t<field>=<value>` per field (see fuzz.py)
//   stdout: one JSON record per line.
//
// A value the typed constructor can't take (a fractional number, a severity outside 0-3, a
// clock that isn't HH:MM or HHMM) is a refusal, as refusing before encode() counts the same.
import 'dart:convert';
import 'dart:io';

import 'package:mecp/mecp.dart';

Map<String, Object?> record(String input) {
  final m = Message.tryParse(input);
  if (m == null) return {'valid': false};
  final t = m.timestamp;
  return {
    'valid': true, 'severity': m.severity.digit, 'codes': m.codes, 'freetext': m.freetextTail,
    'appDesignator': m.appDesignator,
    'gps': m.gps == null ? null : {'lat': m.gps!.lat, 'lon': m.gps!.lon},
    'timestamp': t == null
        ? null
        : '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}',
    'language': m.language, 'callsign': m.callsign, 'reference': m.reference,
    'pax': m.pax, 'duration': m.duration?.inMinutes,
  };
}

String fromHex(String hex) =>
    utf8.decode([for (var i = 0; i + 1 < hex.length; i += 2) int.parse(hex.substring(i, i + 2), radix: 16)],
        allowMalformed: true);

int? whole(String text) {
  final number = num.tryParse(text);
  return number != null && number == number.truncate() && number.isFinite ? number.toInt() : null;
}

HourMinute? clock(String text) {
  final value = text.startsWith('@') ? text.substring(1) : text;
  final match = RegExp(r'^([0-9]{2}):?([0-9]{2})$').firstMatch(value);
  if (match == null || (value.length == 5) != value.contains(':')) return null;
  return (hour: int.parse(match[1]!), minute: int.parse(match[2]!));
}

class Unrepresentable implements Exception {}

T need<T>(T? value) => value ?? (throw Unrepresentable());

Map<String, Object?> encodeResult(List<String> fields) {
  final given = {for (final field in fields) field.substring(0, field.indexOf('=')): field.substring(field.indexOf('=') + 1)};
  try {
    final severity = need(whole(given['severity'] ?? ''));
    if (severity < 0 || severity >= Severity.values.length) throw Unrepresentable();
    final position = given['gps']?.split(',');
    final message = Message(
      severity: Severity.values[severity],
      codes: [for (final code in (given['codes'] ?? '').split(',')) if (given['codes']!.isNotEmpty) fromHex(code)],
      freetextTail: given['freetext'] == null ? null : fromHex(given['freetext']!),
      appDesignator: given['appDesignator'] == null ? null : fromHex(given['appDesignator']!),
      gps: position == null ? null : Gps(lat: double.parse(position[0]), lon: double.parse(position[1])),
      timestamp: given['timestamp'] == null ? null : need(clock(fromHex(given['timestamp']!))),
      language: given['language'] == null ? null : fromHex(given['language']!),
      callsign: given['callsign'] == null ? null : fromHex(given['callsign']!),
      reference: given['reference'] == null ? null : fromHex(given['reference']!),
      pax: given['pax'] == null ? null : need(whole(given['pax']!)),
      duration: given['duration'] == null ? null : Duration(minutes: need(whole(given['duration']!))),
    );
    return {'canonical': message.encode()};
  } on Unrepresentable {
    return {'canonical': null};
  } on EncodeException {
    return {'canonical': null};
  }
}

void main(List<String> arguments) {
  final encode = arguments.isNotEmpty && arguments.first == 'encode';
  final out = StringBuffer();
  String? line;
  while ((line = stdin.readLineSync(encoding: latin1)) != null) {
    final parts = line!.split('\t');
    if (line.isEmpty) continue;
    final id = parts.first;
    try {
      final result = encode ? encodeResult(parts.sublist(1)) : record(fromHex(parts.length > 1 ? parts[1] : ''));
      out.writeln(jsonEncode({'id': id, 'result': result}));
    } catch (e) {
      out.writeln(jsonEncode({'id': id, 'error': '$e'}));
    }
  }
  stdout.write(out);
}
