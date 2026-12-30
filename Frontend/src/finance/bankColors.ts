export function bankColor(bank: string, name = '', fallback = '#7164ed') { const text = (bank + ' ' + name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); if (text.includes('nubank'))
    return '#820ad1'; if (text.includes('itau'))
    return '#ec7000'; if (text.includes('santander'))
    return '#ec0000'; return fallback; }
