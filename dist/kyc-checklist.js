export const KYC_ITEMS = Object.freeze([
  { key:'form', pt:'Ficha cadastral', en:'Registration form' },
  { key:'address', pt:'Comprovante de endereço', en:'Proof of address' },
  { key:'funds', pt:'Declaração de origem dos recursos', en:'Source-of-funds statement' }
]);

export const kycSource = Object.freeze({ documentId:'politica-kyc', version:'1.0', item:'3.1' });

export function compareKycChecklist(checklist, locale = 'pt') {
  if (!checklist || typeof checklist !== 'object' || Array.isArray(checklist) ||
      Object.keys(checklist).length !== KYC_ITEMS.length || KYC_ITEMS.some(item => typeof checklist[item.key] !== 'boolean')) {
    return null;
  }
  const en = locale === 'en';
  const missing = KYC_ITEMS.filter(item => !checklist[item.key]);
  return {
    status:'ok',
    claims:[
      missing.length
        ? (en ? 'Missing items: ' : 'Itens pendentes: ') + missing.map(item => item[en ? 'en' : 'pt']).join(', ') + '.'
        : (en ? 'All three required items are marked.' : 'Os três itens exigidos estão marcados.'),
      en ? 'The analyst reviews the checklist and decides eligibility.' : 'O analista revisa o checklist e decide a elegibilidade.'
    ],
    sources:[kycSource, { ...kycSource, item:'3.2' }],
    missing:missing.map(item => item.key)
  };
}
