'use strict';

const qrDialog = document.getElementById('lab-qr');
const openLabQr = document.getElementById('open-lab-qr');
const closeLabQr = document.getElementById('close-lab-qr');

if (typeof qrDialog.showModal === 'function') {
  openLabQr.parentElement.hidden = false;
  openLabQr.addEventListener('click', () => qrDialog.showModal());
  closeLabQr.addEventListener('click', () => qrDialog.close());
  qrDialog.addEventListener('close', () => openLabQr.focus());
}
