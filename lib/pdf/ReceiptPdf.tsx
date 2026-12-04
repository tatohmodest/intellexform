import React from 'react';
import path from 'path';
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { receiptDate, xaf, type Receipt } from '@/lib/receipts';

const INK = '#0c1116';
const GREEN = '#00b369';
const DEEP = '#009a5a';
const SOFT = '#4b5563';
const LINE = '#e7e9ec';

const s = StyleSheet.create({
  page: { padding: 0, fontSize: 10.5, color: INK, fontFamily: 'Helvetica' },
  band: { backgroundColor: INK, paddingHorizontal: 44, paddingVertical: 26, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logo: { width: 120, height: 48 },
  bandRight: { alignItems: 'flex-end' },
  bandTitle: { color: '#ffffff', fontSize: 18, fontFamily: 'Helvetica-Bold' },
  bandSub: { color: '#9aa4ae', fontSize: 9.5, marginTop: 3 },
  body: { paddingHorizontal: 44, paddingTop: 22 },
  paid: { alignSelf: 'flex-start', backgroundColor: '#e8f8f0', color: DEEP, fontFamily: 'Helvetica-Bold', fontSize: 9.5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  amount: { fontSize: 30, fontFamily: 'Helvetica-Bold', marginTop: 10, letterSpacing: -0.5 },
  amountSub: { color: SOFT, marginTop: 4 },
  table: { marginTop: 18, borderTopWidth: 1, borderColor: LINE },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7.5, borderBottomWidth: 1, borderColor: LINE },
  k: { color: SOFT },
  v: { fontFamily: 'Helvetica-Bold', maxWidth: 300, textAlign: 'right' },
  note: { marginTop: 16, padding: 12, backgroundColor: '#f3fbf7', borderRadius: 8, color: SOFT, lineHeight: 1.5 },
  foot: { position: 'absolute', bottom: 30, left: 44, right: 44, borderTopWidth: 1, borderColor: LINE, paddingTop: 10, flexDirection: 'row', justifyContent: 'space-between', color: '#8b95a1', fontSize: 8.5 },
});

/** Strip characters the built-in PDF fonts cannot draw. */
function clean(t: string) {
  return t.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/·/g, '-').replace(/[^ -~ -ÿ–—]/g, '');
}

export default function ReceiptPdf({ r }: { r: Receipt }) {
  const logo = path.join(process.cwd(), 'public', 'logo.png');
  const rows: Array<[string, string]> = [
    ['Date paid', receiptDate(r.paidAt)],
    ['Paid by', r.payer],
    ...(r.matricule ? ([['Student ID', r.matricule]] as Array<[string, string]>) : []),
    ...(r.email ? ([['Email', r.email]] as Array<[string, string]>) : []),
    ['Type', r.kindLabel],
    ['Payment method', r.phone ? `${r.method} (${r.phone})` : r.method],
    ['Transaction', r.transactionId],
    ['Amount paid', xaf(r.amountXAF)],
  ];
  return (
    <Document title={`InTelleX receipt ${r.number}`} author="InTelleX by Looping Binary">
      <Page size="A5" style={s.page}>
        <View style={s.band}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={logo} style={s.logo} />
          <View style={s.bandRight}>
            <Text style={s.bandTitle}>Receipt</Text>
            <Text style={s.bandSub}>{r.number}</Text>
          </View>
        </View>
        <View style={s.body}>
          <Text style={s.paid}>PAID</Text>
          <Text style={s.amount}>{xaf(r.amountXAF)}</Text>
          <Text style={s.amountSub}>{clean(r.item)}</Text>
          <View style={s.table}>
            {rows.map(([k, v]) => (
              <View key={k} style={s.row}>
                <Text style={s.k}>{k}</Text>
                <Text style={k === 'Amount paid' ? [s.v, { color: DEEP }] : s.v}>{clean(v)}</Text>
              </View>
            ))}
          </View>
          <Text style={s.note}>
            Thank you. Keep this receipt as proof of payment. Questions: intellexplatform@gmail.com or WhatsApp +237 650 318 856.
          </Text>
        </View>
        <View style={s.foot} fixed>
          <Text>InTelleX by Looping Binary - Douala, Cameroon</Text>
          <Text style={{ color: GREEN }}>intellex.loopingbinary.com</Text>
        </View>
      </Page>
    </Document>
  );
}
