import './style.css';
import { auth, googleProvider } from './firebaseConfig.js';
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';

// 관리자 UID 목록 (환경변수에서 불러오기, 쉼표로 구분)
const ADMIN_UIDS_STRING = import.meta.env.VITE_ADMIN_UID || '';
const ADMIN_UIDS = ADMIN_UIDS_STRING
  .split(',')
  .map(uid => uid.trim())
  .filter(uid => uid.length > 0);

// 관리자 여부 확인 함수
function isAdmin(user) {
  if (!user || ADMIN_UIDS.length === 0) return false;
  return ADMIN_UIDS.includes(user.uid);
}

// 메인 페이지 초기화
document.addEventListener('DOMContentLoaded', () => {
  const app = document.querySelector('#app');
  
  // 초기 UI 렌더링 (로그인 전)
  renderLoginUI();
  
  // 인증 상태 변화 감지
  onAuthStateChanged(auth, (user) => {
    if (user) {
      // 로그인된 경우
      renderMainUI(user);
    } else {
      // 로그인되지 않은 경우
      renderLoginUI();
    }
  });
});

// 로그인 UI 렌더링
function renderLoginUI() {
  const app = document.querySelector('#app');
  
  app.innerHTML = `
    <div class="main-container">
      <h1>🌟 사회정서학습</h1>
      <h2>SEL Chatbot</h2>
      <p class="description">
        오늘 하루 학교 생활은 어땠나요?<br>
        챗봇과 대화하며 하루를 돌아보고, 그림으로 표현해보세요.
      </p>
      <div class="login-container">
        <button class="btn btn-google" id="btn-google-login">
          <span>🔐 Google로 로그인</span>
        </button>
      </div>
    </div>
  `;

  // Google 로그인 버튼 이벤트
  document.getElementById('btn-google-login').addEventListener('click', handleGoogleLogin);
}

// 메인 UI 렌더링 (로그인 후)
function renderMainUI(user) {
  const app = document.querySelector('#app');
  const isAdminUser = isAdmin(user);
  
  app.innerHTML = `
    <div class="main-container">
      <div class="user-info">
        <div class="user-profile">
          <img src="${user.photoURL || ''}" alt="프로필" class="user-avatar" onerror="this.style.display='none'">
          <div class="user-details">
            <p class="user-name">${user.displayName || '사용자'}</p>
            <p class="user-email">${user.email || ''}</p>
          </div>
        </div>
        <button class="btn btn-logout" id="btn-logout">
          <span>로그아웃</span>
        </button>
      </div>
      <h1>🌟 사회정서학습</h1>
      <h2>SEL Chatbot</h2>
      <p class="description">
        오늘 하루 학교 생활은 어땠나요?<br>
        챗봇과 대화하며 하루를 돌아보고, 그림으로 표현해보세요.
      </p>
      <div class="btn-container">
        <button class="btn btn-student" id="btn-student">
          <span>👨‍🎓 학생 활동</span>
        </button>
        ${isAdminUser ? `
        <button class="btn btn-teacher" id="btn-teacher">
          <span>👩‍🏫 교사 모니터링</span>
        </button>
        ` : ''}
      </div>
    </div>
  `;

  // 학생 활동 페이지로 이동
  document.getElementById('btn-student').addEventListener('click', () => {
    window.location.href = 'student.html';
  });

  // 교사 모니터링 페이지로 이동 (관리자만)
  if (isAdminUser) {
    document.getElementById('btn-teacher').addEventListener('click', () => {
      window.location.href = 'teacherMonitor.html';
    });
  }

  // 로그아웃 버튼
  document.getElementById('btn-logout').addEventListener('click', handleLogout);
}

// Google 로그인 처리
async function handleGoogleLogin() {
  try {
    const btn = document.getElementById('btn-google-login');
    btn.disabled = true;
    btn.innerHTML = '<span>로그인 중...</span>';
    
    await signInWithPopup(auth, googleProvider);
    // 로그인 성공 시 onAuthStateChanged가 자동으로 호출되어 UI가 업데이트됨
  } catch (error) {
    console.error('Google 로그인 오류:', error);
    alert('로그인에 실패했습니다. 다시 시도해주세요.');
    
    const btn = document.getElementById('btn-google-login');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<span>🔐 Google로 로그인</span>';
    }
  }
}

// 로그아웃 처리
async function handleLogout() {
  try {
    await signOut(auth);
    // 로그아웃 성공 시 onAuthStateChanged가 자동으로 호출되어 UI가 업데이트됨
  } catch (error) {
    console.error('로그아웃 오류:', error);
    alert('로그아웃에 실패했습니다.');
  }
}

