import { DEMO_ACCOUNTS, ROLE_LABELS } from '../config/constants.js';
import {
  state,
  setAuthSession,
  clearAuthSession,
  normalizeUserProfile,
  persistUser
} from '../state/store.js';
import {
  loginAccount,
  registerAccount,
  fetchCurrentUser,
  updateProfileApi
} from '../api/authApi.js';
import { syncRoleNavigation } from './sidebar.js';
import { triggerLucide } from '../utils/dom.js';

let onAuthChangedCallback = null;

function showModalError(msg) {
  const errEl = document.getElementById('modal-validation-error');
  const okEl = document.getElementById('modal-validation-success');
  if (okEl) okEl.classList.add('hidden');
  if (errEl) {
    errEl.innerText = msg;
    errEl.classList.remove('hidden');
  }
}

function showModalSuccess(msg) {
  const okEl = document.getElementById('modal-validation-success');
  const errEl = document.getElementById('modal-validation-error');
  if (errEl) errEl.classList.add('hidden');
  if (okEl) {
    okEl.innerText = msg;
    okEl.classList.remove('hidden');
  }
}

function clearModalMessages() {
  const errEl = document.getElementById('modal-validation-error');
  const okEl = document.getElementById('modal-validation-success');
  if (errEl) {
    errEl.classList.add('hidden');
    errEl.innerText = '';
  }
  if (okEl) {
    okEl.classList.add('hidden');
    okEl.innerText = '';
  }
}

function getRoleBadgeStyle(rol) {
  if (rol === 'admin') {
    return 'bg-uns-burgundy/15 text-uns-burgundy dark:bg-uns-burgundy/35 dark:text-rose-200 border-uns-burgundy/30';
  }
  if (rol === 'docente_tutor') {
    return 'bg-amber-500/15 text-amber-700 dark:bg-amber-500/25 dark:text-amber-200 border-amber-500/30';
  }
  return 'bg-sky-500/12 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200 border-sky-500/25';
}

export function updateUserUI() {
  const avatarEl = document.getElementById('user-avatar-initials');
  const nameEl = document.getElementById('user-display-name');
  const codeEl = document.getElementById('user-display-code');
  const roleBadgeEl = document.getElementById('user-role-badge');
  const creditsBadgeEl = document.getElementById('user-credits-badge');
  const topCodeEl = document.getElementById('top-user-code');
  const topRoleEl = document.getElementById('top-role-pill');

  if (!state.isAuthenticated) {
    if (avatarEl) avatarEl.innerText = 'UNS';
    if (nameEl) nameEl.innerText = 'Iniciar Sesión';
    if (codeEl) codeEl.innerText = 'Cuenta @uns.edu.pe';
    if (roleBadgeEl) {
      roleBadgeEl.innerText = 'Invitado';
      roleBadgeEl.className =
        'text-[9px] font-bold px-1.5 py-0.5 rounded-md border bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300/60 dark:border-slate-700';
    }
    if (creditsBadgeEl) creditsBadgeEl.classList.add('hidden');
    if (topCodeEl) topCodeEl.innerText = 'Iniciar Sesión';
    if (topRoleEl) topRoleEl.classList.add('hidden');
    syncRoleNavigation();
    return;
  }

  const u = state.user;
  const initials = `${(u.nombres || 'U').charAt(0)}${(u.apellidos || 'S').charAt(0)}`.toUpperCase();
  const roleLabel = ROLE_LABELS[u.rol] || 'Estudiante';
  const credits = Number(u.creditos_aprobados ?? 0);

  if (avatarEl) avatarEl.innerText = initials;
  if (nameEl) nameEl.innerText = `${u.nombres} ${u.apellidos}`.trim();
  if (codeEl) codeEl.innerText = `${u.codigo} • ${u.ciclo}`;

  if (roleBadgeEl) {
    roleBadgeEl.innerText = roleLabel;
    roleBadgeEl.className = `text-[9px] font-bold px-1.5 py-0.5 rounded-md border ${getRoleBadgeStyle(u.rol)}`;
  }

  if (creditsBadgeEl) {
    creditsBadgeEl.classList.remove('hidden');
    creditsBadgeEl.innerText = `${credits} cr.`;
    creditsBadgeEl.className =
      credits >= 140
        ? 'text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md border bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
        : 'text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-md border bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25';
  }

  if (topCodeEl) topCodeEl.innerText = u.codigo || u.email;
  if (topRoleEl) {
    topRoleEl.classList.remove('hidden');
    topRoleEl.innerText = `${roleLabel} • ${credits} cr.`;
    topRoleEl.className = `hidden lg:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${getRoleBadgeStyle(u.rol)}`;
  }

  syncRoleNavigation();
}

function setAuthModalTab(tab) {
  let target = tab;
  if (target === 'profile' && !state.isAuthenticated) target = 'login';
  state.authModalTab = target;

  const tabLogin = document.getElementById('auth-tab-login');
  const tabRegister = document.getElementById('auth-tab-register');
  const tabProfile = document.getElementById('auth-tab-profile');

  const panelLogin = document.getElementById('auth-panel-login');
  const panelRegister = document.getElementById('auth-panel-register');
  const panelProfile = document.getElementById('auth-panel-profile');

  const titleEl = document.getElementById('modal-profile-title');
  const subtitleEl = document.getElementById('modal-profile-subtitle');

  const activeCls = 'flex-1 py-2 px-3 rounded-xl text-xs font-bold btn-uns-primary text-center';
  const inactiveCls =
    'flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer text-center transition';

  if (tabProfile) tabProfile.classList.toggle('hidden', !state.isAuthenticated);
  if (tabLogin) tabLogin.className = target === 'login' ? activeCls : inactiveCls;
  if (tabRegister) tabRegister.className = target === 'register' ? activeCls : inactiveCls;
  if (tabProfile && state.isAuthenticated) {
    tabProfile.className = target === 'profile' ? activeCls : inactiveCls;
  }

  panelLogin?.classList.toggle('hidden', target !== 'login');
  panelRegister?.classList.toggle('hidden', target !== 'register');
  panelProfile?.classList.toggle('hidden', target !== 'profile');

  if (titleEl && subtitleEl) {
    if (target === 'login') {
      titleEl.innerText = 'Acceso Institucional UNS';
      subtitleEl.innerText = 'Autenticación oficial @uns.edu.pe (HU02 • SC-003)';
    } else if (target === 'register') {
      titleEl.innerText = 'Crear Cuenta Institucional';
      subtitleEl.innerText = 'Registro exclusivo para estudiantes y docentes @uns.edu.pe (HU01)';
    } else {
      titleEl.innerText = 'Mi Perfil Académico UNS';
      subtitleEl.innerText = 'Actualiza tus datos y créditos aprobados para FUT y PPP (HU05 • SC-002)';
    }
  }

  if (target === 'profile' && state.isAuthenticated) {
    populateProfileForm();
  }

  triggerLucide();
}

function populateProfileForm() {
  const u = state.user;
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val ?? '';
  };

  setVal('modal-nombres', u.nombres);
  setVal('modal-apellidos', u.apellidos);
  setVal('modal-codigo', u.codigo);
  setVal('modal-dni', u.dni);
  setVal('modal-correo', u.email || u.correo);
  setVal('modal-telefono', u.telefono);
  setVal('modal-ciclo', u.ciclo || 'VIII Ciclo');
  setVal('modal-creditos', u.creditos_aprobados ?? 145);

  const rolePill = document.getElementById('modal-current-role-badge');
  if (rolePill) {
    rolePill.innerText = ROLE_LABELS[u.rol] || 'Estudiante';
    rolePill.className = `text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${getRoleBadgeStyle(u.rol)}`;
  }

  updateProfileCreditsHint();
}

function updateProfileCreditsHint() {
  const input = document.getElementById('modal-creditos');
  const hint = document.getElementById('modal-creditos-hint');
  if (!input || !hint) return;
  const val = Number(input.value || 0);
  if (val < 140) {
    hint.innerText = `Con ${val} créditos el sistema bloqueará Carta PPP (mín. 140 cr. — Art. 15 / SC-002).`;
    hint.className = 'text-[10px] text-rose-600 dark:text-rose-300 font-medium mt-1';
  } else {
    hint.innerText = `Con ${val} créditos cumples el mínimo de 140 cr. para Carta PPP (Art. 15).`;
    hint.className = 'text-[10px] text-emerald-600 dark:text-emerald-400 font-medium mt-1';
  }
}

export function openAuthModal(preferredTab = null, infoMessage = null) {
  const modal = document.getElementById('profile-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  state.isAuthModalOpen = true;
  clearModalMessages();

  const targetTab = preferredTab || (state.isAuthenticated ? 'profile' : 'login');
  setAuthModalTab(targetTab);

  if (infoMessage) {
    showModalError(infoMessage);
  }

  setTimeout(() => {
    const focusId =
      targetTab === 'login'
        ? 'login-email'
        : targetTab === 'register'
        ? 'reg-nombres'
        : 'modal-nombres';
    document.getElementById(focusId)?.focus();
  }, 60);
}

export function closeAuthModal() {
  const modal = document.getElementById('profile-modal');
  if (modal) modal.classList.add('hidden');
  state.isAuthModalOpen = false;
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  clearModalMessages();

  const email = document.getElementById('login-email')?.value.trim().toLowerCase() || '';
  const password = document.getElementById('login-password')?.value || '';

  if (!/^[a-zA-Z0-9._%+-]+@uns\.edu\.pe$/i.test(email)) {
    showModalError('Debes ingresar un correo institucional con dominio @uns.edu.pe.');
    return;
  }
  if (password.length < 6) {
    showModalError('Ingresa tu contraseña institucional.');
    return;
  }

  const btn = document.getElementById('login-submit-btn');
  const origHtml = btn?.innerHTML;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Verificando credenciales...</span>';
    triggerLucide();
  }

  try {
    const res = await loginAccount(email, password);
    const token = res.access_token || res.token;
    const profile = res.user || res.profile || res;
    if (!token) throw new Error('El servidor no devolvió un token de sesión válido.');

    setAuthSession(token, profile);
    updateUserUI();
    closeAuthModal();
    onAuthChangedCallback?.('login');
  } catch (err) {
    showModalError(err.detail || err.message || 'Error al iniciar sesión.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
      triggerLucide();
    }
  }
}

async function handleRegisterSubmit(e) {
  e.preventDefault();
  clearModalMessages();

  const nombres = document.getElementById('reg-nombres')?.value.trim() || '';
  const apellidos = document.getElementById('reg-apellidos')?.value.trim() || '';
  const codigo_estudiante = document.getElementById('reg-codigo')?.value.trim() || '';
  const dni = document.getElementById('reg-dni')?.value.trim() || '';
  const email = document.getElementById('reg-email')?.value.trim().toLowerCase() || '';
  const password = document.getElementById('reg-password')?.value || '';
  const ciclo = document.getElementById('reg-ciclo')?.value || 'VIII Ciclo';
  const telefono = document.getElementById('reg-telefono')?.value.trim() || '';
  const creditos_aprobados = Number(document.getElementById('reg-creditos')?.value ?? 0);

  if (!nombres || !apellidos) {
    showModalError('Ingresa tus nombres y apellidos completos.');
    return;
  }
  if (!/^\d{10}$/.test(codigo_estudiante)) {
    showModalError('El código universitario UNS debe tener exactamente 10 dígitos numéricos.');
    return;
  }
  if (!/^\d{8}$/.test(dni)) {
    showModalError('El DNI debe contener exactamente 8 dígitos numéricos.');
    return;
  }
  if (!/^[a-zA-Z0-9._%+-]+@uns\.edu\.pe$/i.test(email)) {
    showModalError('Solo se admiten correos institucionales @uns.edu.pe.');
    return;
  }
  if (password.length < 8) {
    showModalError('La contraseña debe tener al menos 8 caracteres.');
    return;
  }
  if (Number.isNaN(creditos_aprobados) || creditos_aprobados < 0 || creditos_aprobados > 260) {
    showModalError('Los créditos aprobados deben estar entre 0 y 260.');
    return;
  }

  const btn = document.getElementById('register-submit-btn');
  const origHtml = btn?.innerHTML;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Creando cuenta UNS...</span>';
    triggerLucide();
  }

  try {
    const res = await registerAccount({
      email,
      password,
      nombres,
      apellidos,
      codigo_estudiante,
      dni,
      ciclo,
      telefono,
      creditos_aprobados
    });

    let token = res.access_token || res.token;
    let profile = res.user || res.profile || res;

    if (!token) {
      const loginRes = await loginAccount(email, password);
      token = loginRes.access_token || loginRes.token;
      profile = loginRes.user || loginRes.profile || profile;
    }

    setAuthSession(token, profile);
    updateUserUI();
    closeAuthModal();
    onAuthChangedCallback?.('register');
  } catch (err) {
    showModalError(err.detail || err.message || 'No se pudo crear la cuenta.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
      triggerLucide();
    }
  }
}

async function handleSaveUserProfile(e) {
  e.preventDefault();
  clearModalMessages();

  const nombres = document.getElementById('modal-nombres')?.value.trim() || '';
  const apellidos = document.getElementById('modal-apellidos')?.value.trim() || '';
  const codigo_estudiante = document.getElementById('modal-codigo')?.value.trim() || '';
  const dni = document.getElementById('modal-dni')?.value.trim() || '';
  const telefono = document.getElementById('modal-telefono')?.value.trim() || '';
  const ciclo = document.getElementById('modal-ciclo')?.value || 'VIII Ciclo';
  const creditos_aprobados = Number(document.getElementById('modal-creditos')?.value ?? 0);

  if (!nombres || !apellidos) {
    showModalError('Por favor ingresa nombres y apellidos completos.');
    return;
  }
  if (!/^\d{10}$/.test(codigo_estudiante)) {
    showModalError('El código de estudiante UNS debe tener exactamente 10 dígitos numéricos.');
    return;
  }
  if (!/^\d{8}$/.test(dni)) {
    showModalError('El DNI debe contener exactamente 8 dígitos numéricos.');
    return;
  }
  if (Number.isNaN(creditos_aprobados) || creditos_aprobados < 0 || creditos_aprobados > 260) {
    showModalError('Los créditos aprobados deben estar entre 0 y 260.');
    return;
  }

  const btn = document.getElementById('modal-save-btn');
  const origHtml = btn?.innerHTML;
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Guardando perfil...</span>';
    triggerLucide();
  }

  try {
    const updated = await updateProfileApi({
      nombres,
      apellidos,
      codigo_estudiante,
      dni,
      telefono,
      ciclo,
      creditos_aprobados
    });
    const profileObj = updated.user || updated.profile || updated;
    state.user = normalizeUserProfile({ ...state.user, ...profileObj });
    persistUser();
    updateUserUI();
    showModalSuccess('Perfil académico actualizado correctamente.');
    onAuthChangedCallback?.('profile');
    setTimeout(() => closeAuthModal(), 500);
  } catch (err) {
    showModalError(err.detail || err.message || 'No se pudo actualizar el perfil.');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = origHtml;
      triggerLucide();
    }
  }
}

function handleLogout() {
  clearAuthSession();
  updateUserUI();
  closeAuthModal();
  onAuthChangedCallback?.('logout');
}

export async function restoreSessionOnBoot() {
  if (!state.authToken) {
    updateUserUI();
    return;
  }
  try {
    const res = await fetchCurrentUser();
    const profile = res.user || res.profile || res;
    setAuthSession(state.authToken, profile);
    updateUserUI();
    onAuthChangedCallback?.('restored');
  } catch (err) {
    if (err.status === 401) {
      clearAuthSession();
      updateUserUI();
      onAuthChangedCallback?.('expired');
    } else {
      // Backend offline: keep cached session cleanly
      updateUserUI();
    }
  }
}

export function initProfileModal(onAuthChanged) {
  onAuthChangedCallback = onAuthChanged;
  updateUserUI();

  // Delegated click handlers so dynamic Auth Gate buttons work everywhere
  document.addEventListener('click', (e) => {
    const authTrigger = e.target.closest('[data-open-auth]');
    if (authTrigger) {
      const mode = authTrigger.getAttribute('data-open-auth') || null;
      openAuthModal(mode);
      return;
    }
    const profileTrigger = e.target.closest('[data-open-profile]');
    if (profileTrigger) {
      openAuthModal(state.isAuthenticated ? 'profile' : 'login');
    }
  });

  document.getElementById('auth-tab-login')?.addEventListener('click', () => {
    clearModalMessages();
    setAuthModalTab('login');
  });
  document.getElementById('auth-tab-register')?.addEventListener('click', () => {
    clearModalMessages();
    setAuthModalTab('register');
  });
  document.getElementById('auth-tab-profile')?.addEventListener('click', () => {
    clearModalMessages();
    setAuthModalTab('profile');
  });

  // Demo quick-fill pills
  document.querySelectorAll('[data-demo-account]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-demo-account');
      const acc = DEMO_ACCOUNTS.find(a => a.key === key);
      if (!acc) return;
      const emailEl = document.getElementById('login-email');
      const passEl = document.getElementById('login-password');
      if (emailEl) emailEl.value = acc.email;
      if (passEl) passEl.value = acc.password;
      clearModalMessages();
    });
  });

  document.getElementById('auth-login-form')?.addEventListener('submit', handleLoginSubmit);
  document.getElementById('auth-register-form')?.addEventListener('submit', handleRegisterSubmit);
  document.getElementById('auth-profile-form')?.addEventListener('submit', handleSaveUserProfile);
  document.getElementById('modal-creditos')?.addEventListener('input', updateProfileCreditsHint);
  document.getElementById('modal-logout-btn')?.addEventListener('click', handleLogout);
  document.getElementById('modal-close-btn')?.addEventListener('click', closeAuthModal);

  const modal = document.getElementById('profile-modal');
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeAuthModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.isAuthModalOpen) {
      closeAuthModal();
    }
  });

  window.addEventListener('nexus:auth-expired', (evt) => {
    updateUserUI();
    onAuthChangedCallback?.('expired');
    openAuthModal(
      'login',
      evt.detail?.message || 'Tu sesión expiró. Inicia sesión nuevamente con tu cuenta @uns.edu.pe.'
    );
  });
}
