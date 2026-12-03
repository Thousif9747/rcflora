import { useMemo, useState } from 'react'
import { Leaf, Plus, Printer, RotateCcw, Trash2 } from 'lucide-react'
import { Button } from '../components/DesignKit.jsx'

const formatPrice = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(value)
const formatDate = value => new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' }).format(new Date(value + 'T00:00:00'))

const today = () => new Date().toISOString().slice(0, 10)
const makeBillNumber = () => `RCF-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${String(Date.now()).slice(-4)}`
const blankItem = () => ({ id: crypto.randomUUID(), description: '', quantity: 1, price: '', gst: 0 })
const safeNumber = value => Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0)

const fieldClass = 'w-full px-3 py-2 text-sm placeholder:text-stone-400'
const labelClass = 'mb-1.5 block text-[11px] font-bold uppercase tracking-[.12em] text-[#526259]'

function amountInWords(value) {
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const twoDigits = n => n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`
  const threeDigits = n => `${n >= 100 ? `${ones[Math.floor(n / 100)]} Hundred ` : ''}${twoDigits(n % 100)}`.trim()
  let n = Math.floor(safeNumber(value))
  if (!n) return 'Zero Rupees Only'
  const parts = []
  const scales = [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']]
  scales.forEach(([size, name]) => {
    if (n >= size) {
      parts.push(`${threeDigits(Math.floor(n / size))} ${name}`)
      n %= size
    }
  })
  if (n) parts.push(threeDigits(n))
  return `${parts.join(' ')} Rupees Only`
}

function Section({ number, title, children }) {
  return (
    <section className="border-b border-stone-200 px-5 py-5 last:border-0 sm:px-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-6 w-6 place-items-center rounded-md bg-[#153c29] text-[10px] font-bold text-white">{number}</span>
        <h2 className="text-sm font-bold text-[#153c29]">{title}</h2>
      </div>
      {children}
    </section>
  )
}

export default function BillGenerator() {
  const initial = () => ({
    billNumber: makeBillNumber(), date: today(), customerName: '', phone: '', address: '',
    gstNumber: '', discount: '', notes: '', status: 'Paid', paymentMode: 'Cash',
  })
  const [bill, setBill] = useState(initial)
  const [items, setItems] = useState([blankItem()])
  const setField = (field, value) => setBill(current => ({ ...current, [field]: value }))
  const setItem = (id, field, value) => setItems(current => current.map(item => item.id === id ? { ...item, [field]: value } : item))

  const totals = useMemo(() => {
    const rows = items.map(item => {
      const quantity = safeNumber(item.quantity)
      const price = safeNumber(item.price)
      const gstRate = Math.min(100, safeNumber(item.gst))
      const base = quantity * price
      const tax = base * gstRate / 100
      return { ...item, quantity, price, gstRate, base, tax, total: base + tax }
    })
    const subtotal = rows.reduce((sum, row) => sum + row.base, 0)
    const tax = rows.reduce((sum, row) => sum + row.tax, 0)
    const discount = Math.min(safeNumber(bill.discount), subtotal)
    const taxable = Math.max(0, subtotal - discount)
    const adjustedTax = subtotal ? tax * (taxable / subtotal) : 0
    return { rows, subtotal, discount, taxable, cgst: adjustedTax / 2, sgst: adjustedTax / 2, grandTotal: taxable + adjustedTax }
  }, [items, bill.discount])

  const reset = () => { setBill(initial()); setItems([blankItem()]) }

  return (
    <div className="admin-overview bill-generator">
      <style>{`
        .receipt-paper { background: #fffdf6; box-shadow: 0 18px 55px rgba(16,32,25,.13); }
        .receipt-paper::before,.receipt-paper::after { content:""; position:absolute; left:0; right:0; height:8px; background:radial-gradient(circle at 6px 0,transparent 5px,#fffdf6 5.5px) 0 0/12px 8px repeat-x; }
        .receipt-paper::before { top:-7px; transform:rotate(180deg) } .receipt-paper::after { bottom:-7px }
        .receipt-mobile-items { display:none; }
        @media (max-width: 520px) {
          .receipt-desktop-table { display:none; }
          .receipt-mobile-items { display:block; }
        }
        @media print {
          @page { size:A4; margin:11mm; }
          body * { visibility:hidden !important; }
          .receipt-print,.receipt-print * { visibility:visible !important; }
          .receipt-print { position:absolute !important; inset:0 auto auto 0 !important; width:100% !important; margin:0 !important; padding:0 !important; box-shadow:none !important; border:0 !important; background:white !important; }
          .receipt-print::before,.receipt-print::after { display:none !important; }
          .receipt-desktop-table { display:table !important; }
          .receipt-mobile-items { display:none !important; }
          .receipt-print thead { display:table-header-group !important; }
          .receipt-print tfoot { display:table-footer-group !important; }
          .receipt-print tr { break-inside:avoid; page-break-inside:avoid; }
          .receipt-totals,.receipt-words,.receipt-notes,.receipt-footer { break-inside:avoid; page-break-inside:avoid; }
        }
      `}</style>
      <div className="section-heading">
        <div><h1>Bill Generator</h1><p>Create a receipt for walk-in sales and print it or save it as PDF.</p></div>
        <Button onClick={() => window.print()}><Printer size={17} /> Print / Save PDF</Button>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.08fr)_minmax(430px,.92fr)]">
        <div className="card overflow-hidden">
          <Section number="01" title="Bill details">
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>Bill number</span><input className={fieldClass} value={bill.billNumber} onChange={e => setField('billNumber', e.target.value)} /></label>
              <label><span className={labelClass}>Date</span><input type="date" className={fieldClass} value={bill.date} onChange={e => setField('date', e.target.value)} /></label>
              <label><span className={labelClass}>Payment mode</span><select className={fieldClass} value={bill.paymentMode} onChange={e => setField('paymentMode', e.target.value)}><option>Cash</option><option>UPI</option><option>Card</option><option>Bank Transfer</option></select></label>
              <label><span className={labelClass}>Payment status</span><select className={fieldClass} value={bill.status} onChange={e => setField('status', e.target.value)}><option>Paid</option><option>Payment Due</option><option>Partially Paid</option></select></label>
            </div>
          </Section>
          <Section number="02" title="Customer">
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>Customer name</span><input className={fieldClass} value={bill.customerName} onChange={e => setField('customerName', e.target.value)} placeholder="e.g. Ramesh Kumar" /></label>
              <label><span className={labelClass}>Phone</span><input type="tel" className={fieldClass} value={bill.phone} onChange={e => setField('phone', e.target.value)} placeholder="+91 98765 43210" /></label>
              <label className="sm:col-span-2"><span className={labelClass}>Address</span><textarea rows="2" className={fieldClass} value={bill.address} onChange={e => setField('address', e.target.value)} placeholder="Customer billing address" /></label>
              <label className="sm:col-span-2"><span className={labelClass}>GST number <span className="font-medium normal-case tracking-normal text-stone-400">(optional)</span></span><input className={`${fieldClass} uppercase`} value={bill.gstNumber} onChange={e => setField('gstNumber', e.target.value)} placeholder="22AAAAA0000A1Z5" /></label>
            </div>
          </Section>
          <Section number="03" title="Items">
            <div className="space-y-3">
              {items.map((item, index) => (
                <div key={item.id} className="rounded-xl border border-stone-200 bg-[#fafaf6] p-3">
                  <div className="mb-3 flex items-center justify-between"><span className="text-xs font-bold text-[#153c29]">Item {String(index + 1).padStart(2, '0')}</span><button type="button" disabled={items.length === 1} onClick={() => setItems(current => current.filter(row => row.id !== item.id))} className="rounded-md p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30" aria-label={`Remove item ${index + 1}`}><Trash2 size={15} /></button></div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-[minmax(150px,2fr)_70px_110px_80px]">
                    <label className="col-span-2 sm:col-span-1"><span className={labelClass}>Description</span><input className={fieldClass} value={item.description} onChange={e => setItem(item.id, 'description', e.target.value)} placeholder="Product or service" /></label>
                    <label><span className={labelClass}>Qty</span><input type="number" min="0" step="0.01" className={fieldClass} value={item.quantity} onChange={e => setItem(item.id, 'quantity', e.target.value)} /></label>
                    <label><span className={labelClass}>Unit price</span><input type="number" min="0" step="0.01" className={fieldClass} value={item.price} onChange={e => setItem(item.id, 'price', e.target.value)} placeholder="0.00" /></label>
                    <label><span className={labelClass}>GST %</span><select className={fieldClass} value={item.gst} onChange={e => setItem(item.id, 'gst', e.target.value)}><option value="0">0%</option><option value="5">5%</option><option value="12">12%</option><option value="18">18%</option><option value="28">28%</option></select></label>
                  </div>
                </div>
              ))}
              <button type="button" onClick={() => setItems(current => [...current, blankItem()])} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-700/40 py-3 text-xs font-bold text-emerald-800 hover:bg-emerald-50"><Plus size={15} /> Add another item</button>
            </div>
          </Section>
          <Section number="04" title="Adjustments & notes">
            <div className="grid gap-4 sm:grid-cols-2">
              <label><span className={labelClass}>Overall discount (₹)</span><input type="number" min="0" step="0.01" className={fieldClass} value={bill.discount} onChange={e => setField('discount', e.target.value)} placeholder="0.00" /></label>
              <label className="sm:col-span-2"><span className={labelClass}>Notes <span className="font-medium normal-case tracking-normal text-stone-400">(optional)</span></span><textarea rows="3" className={fieldClass} value={bill.notes} onChange={e => setField('notes', e.target.value)} placeholder="Payment terms, warranty or delivery details…" /></label>
            </div>
          </Section>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#f4f3ec] px-5 py-4 sm:px-6">
            <button onClick={reset} className="inline-flex items-center gap-2 text-xs font-bold text-stone-600 hover:text-red-700"><RotateCcw size={15} /> New bill / Reset</button>
            <span className="text-xs text-stone-500">All calculations update automatically</span>
          </div>
        </div>

        <div className="xl:sticky xl:top-24">
          <div className="mb-3 flex items-center justify-between px-1"><p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#526259]">Live receipt preview</p><span className="flex items-center gap-1.5 text-[11px] text-emerald-700"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Ready to print</span></div>
          <article className="receipt-paper receipt-print relative mx-auto min-h-[690px] w-full max-w-[620px] border border-[#d9d5c8] px-6 py-7 text-[#183024] sm:px-9 sm:py-9">
            <header className="flex items-start justify-between gap-5 border-b-2 border-[#153c29] pb-5">
              <div className="flex items-center gap-3"><Leaf size={36} aria-hidden="true" /><div><h2 className="font-display text-2xl font-bold leading-none">RC Flora</h2><p className="mt-1 text-[9px] font-bold uppercase tracking-[.22em] text-[#68756d]">Bring Nature Home</p></div></div>
              <div className="text-right"><p className="font-display text-xl font-bold text-[#b57a18]">RECEIPT</p><span className="text-[10px] font-bold uppercase tracking-[.12em] text-[#68756d]">{bill.status}</span></div>
            </header>
            <div className="grid grid-cols-2 gap-6 border-b border-[#d9d5c8] py-5 text-xs">
              <div><p className="mb-2 text-[9px] font-bold uppercase tracking-[.16em] text-[#718078]">Billed to</p><strong className="block text-sm">{bill.customerName || 'Walk-in Customer'}</strong>{bill.phone && <p className="mt-1">{bill.phone}</p>}{bill.address && <p className="mt-1 whitespace-pre-line text-[#5d6b63]">{bill.address}</p>}{bill.gstNumber && <p className="mt-2 text-[10px]"><b>GSTIN:</b> {bill.gstNumber}</p>}</div>
              <dl className="grid content-start grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-right"><dt className="text-[9px] font-bold uppercase tracking-wider text-[#718078]">Bill no.</dt><dd className="font-bold">{bill.billNumber || '—'}</dd><dt className="text-[9px] font-bold uppercase tracking-wider text-[#718078]">Date</dt><dd>{bill.date ? formatDate(bill.date) : '—'}</dd><dt className="text-[9px] font-bold uppercase tracking-wider text-[#718078]">Payment</dt><dd>{bill.paymentMode}</dd></dl>
            </div>
            <div className="my-5">
              <table className="receipt-desktop-table w-full min-w-0 text-[11px]">
                <thead><tr className="border-y border-[#a9b3aa] bg-[#edf0e9] text-left text-[9px] uppercase tracking-wider"><th className="px-2 py-2">Item</th><th className="px-2 py-2 text-right">Qty</th><th className="px-2 py-2 text-right">Rate</th><th className="px-2 py-2 text-right">GST</th><th className="px-2 py-2 text-right">Excl. GST</th></tr></thead>
                <tbody>{totals.rows.map((row, index) => <tr key={row.id} className="border-b border-[#deddd4]"><td className="px-2 py-3 font-semibold">{row.description || `Item ${index + 1}`}</td><td className="px-2 py-3 text-right">{row.quantity}</td><td className="px-2 py-3 text-right">{formatPrice(row.price)}</td><td className="px-2 py-3 text-right">{row.gstRate}%</td><td className="px-2 py-3 text-right font-bold">{formatPrice(row.base)}</td></tr>)}</tbody>
              </table>
              <div className="receipt-mobile-items divide-y divide-[#d4d7ce] border-y border-[#a9b3aa]">
                {totals.rows.map((row, index) => (
                  <div key={row.id} className="py-3">
                    <div className="flex items-start justify-between gap-3">
                      <strong className="min-w-0 text-[11px] leading-snug">{row.description || `Item ${index + 1}`}</strong>
                      <strong className="shrink-0 whitespace-nowrap text-[11px]">{formatPrice(row.base)}</strong>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-3 text-[9px] text-[#66736c]">
                      <span className="whitespace-nowrap">{row.quantity} × {formatPrice(row.price)}</span>
                      <span className="whitespace-nowrap">GST {row.gstRate}% · Excl. GST</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="receipt-totals ml-auto w-full max-w-[290px] text-xs">
              {[['Subtotal', totals.subtotal], ['Discount', -totals.discount], ['Taxable amount', totals.taxable], ['CGST', totals.cgst], ['SGST', totals.sgst]].map(([label, value]) => <div key={label} className="flex justify-between border-b border-[#deddd4] py-2"><span className="text-[#607067]">{label}</span><strong>{value < 0 ? `−${formatPrice(Math.abs(value))}` : formatPrice(value)}</strong></div>)}
              <div className="mt-2 flex items-center justify-between border-y-2 border-[#153c29] bg-[#f7edcf] px-3 py-3"><span className="font-bold uppercase tracking-wider">Grand total</span><strong className="text-base text-[#153c29]">{formatPrice(totals.grandTotal)}</strong></div>
            </div>
            <p className="receipt-words mt-4 border-l-2 border-[#d5a63e] pl-3 text-[10px] leading-relaxed"><span className="block font-bold uppercase tracking-wider text-[#718078]">Amount in words</span>{amountInWords(totals.grandTotal)}</p>
            {bill.notes && <div className="receipt-notes mt-5 rounded-md bg-[#f1f2ec] p-3 text-[10px] leading-relaxed"><b className="uppercase tracking-wider">Notes:</b> {bill.notes}</div>}
            <footer className="receipt-footer mt-10 flex items-end justify-between border-t border-dashed border-[#a9b3aa] pt-5 text-[9px] text-[#66736c]"><div><strong className="block text-xs text-[#183024]">Thank you for choosing local.</strong><span>Goods once sold are subject to store policy.</span></div><div className="w-28 border-t border-[#68756d] pt-1 text-center uppercase tracking-wider">Authorised signatory</div></footer>
          </article>
        </div>
      </div>
    </div>
  )
}

