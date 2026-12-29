// Harness adapter for the mecp-org/mecp-dart codec.
// stdin: `<id>\t<hex utf-8 input>`; stdout: one JSON record per line.
import 'dart:convert';
import 'dart:io';

import 'package:mecp/mecp.dart';

Map<String, Object?> record(String input) {
  final m = Message.tryParse(input);
  if (m == null) return {'valid': false};
  final t = m.timestamp;
  return {
    'valid': true, 'severity': m.severity, 'codes': m.codes, 'freetext': m.freetextTail,
    'appDesignator': m.appDesignator,
    'gps': m.gps == null ? null : {'lat': m.gps!.lat, 'lon': m.gps!.lon},
    'timestamp': t == null
        ? null
        : '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}',
    'language': m.language, 'callsign': m.callsign, 'reference': m.reference,
    'pax': m.pax, 'duration': m.duration?.inMinutes,
  };
}

void main() {
  final out = StringBuffer();
  String? line;
  while ((line = stdin.readLineSync(encoding: latin1)) != null) {
    final tab = line!.indexOf('\t');
    if (tab < 0) continue;
    final id = line.substring(0, tab), hex = line.substring(tab + 1);
    final bytes = [for (var i = 0; i < hex.length; i += 2) int.parse(hex.substring(i, i + 2), radix: 16)];
    try {
      out.writeln(jsonEncode({'id': id, 'result': record(utf8.decode(bytes, allowMalformed: true))}));
    } catch (e) {
      out.writeln(jsonEncode({'id': id, 'error': '$e'}));
    }
  }
  stdout.write(out);
}
