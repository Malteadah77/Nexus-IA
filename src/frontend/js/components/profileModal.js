import { state, persistUser } from '../state/store.js';

let onProfileSavedCallback = null;

function showModalError(msg) {
  const errEl = document.getElementById('modal-validation-error');
  if (errEl) {
    errEl.innerText = msg;
    errEl.classList.remove('hidden');
  }
}

function clearModalError() {
  const errEl = document.getElementById('modal-validation-error');
  if (errEl) {
    errEl.classList.add('hidden');
    errEl.innerText = '';
  }
}

export function updateUserUI() {
  const initials = `${state.user.nombres.charAt(0)}${state.user.apellidos.charAt(0)}`;
  const avatarEl = document.getElementById('user-avatar-initials');
  const nameEl = document.getElementById('user-display-name');
  const codeEl = document.getElementById('user-display-code');
  const topCodeEl = document.getElementById('top-user-code');

  if (avatarEl) avatarEl.innerText = initials;
  if (nameEl) nameEl.innerText = state.user.nombres;
  if (codeEl) codeEl.innerText = `${state.user.codigo} • ${state.user.ciclo}`;
  if (topCodeEl) topCodeEl.innerText = state.user.codigo;
}

export function openAuthModal() {
  const modal = document.getElementById('profile-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  state.isAuthModalOpen = true;
  clearModalError();

  document.getElementById('modal-nombres').value = state.user.nombres;
  document.getElementById('modal-apellidos').value = state.user.apellidos;
  document.getElementById('modal-codigo').value = state.user.codigo;
  document.getElementById('modal-dni').value = state.user.dni || '73458921';
  document.getElementById('modal-correo').value = state.user.correo;
  document.getElementById('modal-telefono').value = state.user.telefono || '943-456789';
  document.getElementById('modal-ciclo').value = state.user.ciclo;

  const firstInput = document.getElementById('modal-nombres');
  if (firstInput) setTimeout(() => firstInput.focus(), 50);
}

export function closeAuthModal() {
  const modal = document.getElementById('profile-modal');
  if (modal) modal.classList.add('hidden');
  state.isAuthModalOpen = false;
}

function saveUserProfile() {
  const nombres = document.getElementById('modal-nombres').value.trim();
  const apellidos = document.getElementById('modal-apellidos').value.trim();
  const codigo = document.getElementById('modal-codigo').value.trim();
  const dni = document.getElementById('modal-dni').value.trim();
  const correo = document.getElementById('modal-correo').value.trim();
  const telefono = document.getElementById('modal-telefono').value.trim();
  const ciclo = document.getElementById('modal-ciclo').value;

  clearModalError();

  if (!nombres || !apellidos) {
    showModalError('Por favor ingresa nombres y apellidos completos.');
    return;
  }
  if (!/^\d{10}$/.test(codigo)) {
    showModalError('El código de estudiante UNS debe tener exactamente 10 dígitos numéricos (ej. 0202114001).');
    return;
  }
  if (!/^\d{8}$/.test(dni)) {
    showModalError('El DNI debe contener exactamente 8 dígitos numéricos.');
    return;
  }
  if (!/^[a-zA-Z0-9._%+-]+@uns\.edu\.pe$/i.test(correo)) {
    showModalError('El correo debe ser institucional con dominio oficial @uns.edu.pe (ej. kmurrielz@uns.edu.pe).');
    return;
  }

  Object.assign(state.user, { nombres, apellidos, codigo, dni, correo, telefono, ciclo });
  persistUser();
  updateUserUI();
  closeAuthModal();
  onProfileSavedCallback?.();
}

export function initProfileModal(onProfileSaved) {
  onProfileSavedCallback = onProfileSaved;
  updateUserUI();

  document.querySelectorAll('[data-open-profile]').forEach(el => {
    el.addEventListener('click', openAuthModal);
  });

  document.getElementById('modal-close-btn')?.addEventListener('click', closeAuthModal);
  document.getElementById('modal-save-btn')?.addEventListener('click', saveUserProfile);

  const modal = document.getElementById('profile-modal');
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeAuthModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.isAuthModalOpen) {
      closeAuthModal();
    }
  });
}
