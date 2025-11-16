import './style.css';
import { auth, db, storage } from './firebaseConfig.js';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, getDocs, query, orderBy, deleteDoc, doc } from 'firebase/firestore';
import { ref, getDownloadURL } from 'firebase/storage';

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

// 전역 변수
let allSubmissions = [];
let selectedDates = new Set();
let selectedSubmission = null;

// 교사 모니터링 페이지 초기화
document.addEventListener('DOMContentLoaded', () => {
  // 인증 상태 확인
  onAuthStateChanged(auth, (user) => {
    if (!user) {
      // 로그인되지 않은 경우 메인 페이지로 리다이렉트
      window.location.href = 'index.html';
      return;
    }
    
    // 관리자가 아닌 경우 메인 페이지로 리다이렉트
    if (!isAdmin(user)) {
      alert('관리자만 접근할 수 있는 페이지입니다.');
      window.location.href = 'index.html';
      return;
    }
    
    // 관리자인 경우 페이지 초기화
    initTeacherMonitor(user);
  });
});

async function initTeacherMonitor(user) {
  const app = document.querySelector('#app');
  
  app.innerHTML = `
    <div class="teacher-container">
      <div class="user-info-teacher">
        <div class="user-profile-teacher">
          <img src="${user.photoURL || ''}" alt="프로필" class="user-avatar-teacher" onerror="this.style.display='none'">
          <div class="user-details-teacher">
            <p class="user-name-teacher">${user.displayName || '관리자'}</p>
            <p class="user-email-teacher">${user.email || ''}</p>
          </div>
        </div>
        <div class="teacher-controls">
          <button class="btn btn-back" id="btn-back">
            <span>← 메인으로</span>
          </button>
        </div>
      </div>
      <div class="header">
        <h1>👩‍🏫 교사 모니터링</h1>
        <p class="subtitle">학생들의 활동을 확인하세요</p>
      </div>
      <div class="monitor-layout">
        <!-- 좌측: 필터 패널 -->
        <div class="filter-panel">
          <h3>📅 날짜 필터</h3>
          <div id="date-filter-list" class="date-filter-list">
            <p class="loading-text">데이터를 불러오는 중...</p>
          </div>
          <h3>👥 사용자 목록</h3>
          <div id="user-list" class="user-list">
            <p class="empty-text">날짜를 선택해주세요</p>
          </div>
        </div>
        
        <!-- 가운데: 대화 내용 -->
        <div class="conversation-panel">
          <div id="conversation-content" class="conversation-content">
            <p class="empty-text">사용자를 선택해주세요</p>
          </div>
        </div>
        
        <!-- 오른쪽: 그림 -->
        <div class="drawing-panel">
          <div id="drawing-content" class="drawing-content">
            <p class="empty-text">사용자를 선택해주세요</p>
          </div>
        </div>
      </div>
    </div>
  `;
  
  // 메인으로 돌아가기 버튼
  document.getElementById('btn-back').addEventListener('click', () => {
    window.location.href = 'index.html';
  });
  
  // 데이터 로드
  await loadSubmissions();
}

// Firestore에서 모든 제출 데이터 가져오기
async function loadSubmissions() {
  try {
    const submissionsRef = collection(db, 'submissions');
    const q = query(submissionsRef, orderBy('submittedAt', 'desc'));
    const querySnapshot = await getDocs(q);
    
    allSubmissions = [];
    querySnapshot.forEach((doc) => {
      allSubmissions.push({
        id: doc.id,
        ...doc.data()
      });
    });
    
    // 날짜 목록 추출 및 표시
    displayDateFilters();
  } catch (error) {
    console.error('데이터 로드 오류:', error);
    document.getElementById('date-filter-list').innerHTML = 
      '<p class="error-text">데이터를 불러오는 중 오류가 발생했습니다.</p>';
  }
}

// 날짜 필터 표시
function displayDateFilters() {
  const dateFilterList = document.getElementById('date-filter-list');
  
  if (allSubmissions.length === 0) {
    dateFilterList.innerHTML = '<p class="empty-text">제출된 데이터가 없습니다.</p>';
    return;
  }
  
  // 고유한 날짜 추출
  const uniqueDates = [...new Set(allSubmissions.map(sub => sub.date))].sort().reverse();
  
  if (uniqueDates.length === 0) {
    dateFilterList.innerHTML = '<p class="empty-text">날짜 데이터가 없습니다.</p>';
    return;
  }
  
  dateFilterList.innerHTML = uniqueDates.map(date => {
    const count = allSubmissions.filter(sub => sub.date === date).length;
    const isChecked = selectedDates.has(date);
    return `
      <label class="date-checkbox">
        <input type="checkbox" value="${date}" ${isChecked ? 'checked' : ''}>
        <span>${date} (${count}건)</span>
      </label>
    `;
  }).join('');
  
  // 체크박스 이벤트 리스너 추가
  dateFilterList.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
    checkbox.addEventListener('change', (e) => {
      const date = e.target.value;
      if (e.target.checked) {
        selectedDates.add(date);
      } else {
        selectedDates.delete(date);
      }
      displayUserList();
    });
  });
}

// 사용자 목록 표시
function displayUserList() {
  const userList = document.getElementById('user-list');
  
  if (selectedDates.size === 0) {
    userList.innerHTML = '<p class="empty-text">날짜를 선택해주세요</p>';
    return;
  }
  
  // 선택된 날짜의 제출 데이터 필터링
  const filteredSubmissions = allSubmissions.filter(sub => 
    selectedDates.has(sub.date)
  );
  
  if (filteredSubmissions.length === 0) {
    userList.innerHTML = '<p class="empty-text">선택한 날짜에 데이터가 없습니다.</p>';
    return;
  }
  
  // 시간순으로 정렬 (최신순)
  filteredSubmissions.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    if (a.hour !== b.hour) return b.hour - a.hour;
    return b.minute - a.minute;
  });
  
  userList.innerHTML = filteredSubmissions.map(sub => {
    const timeStr = `${String(sub.hour).padStart(2, '0')}:${String(sub.minute).padStart(2, '0')}`;
    const isSelected = selectedSubmission?.id === sub.id;
    return `
      <div class="user-item ${isSelected ? 'selected' : ''}" data-id="${sub.id}">
        <div class="user-item-content">
          <span class="user-item-name">${sub.userName}</span>
          <span class="user-item-time">(${sub.date}, ${timeStr})</span>
        </div>
        <button class="btn-delete" data-id="${sub.id}">
          🗑️
        </button>
      </div>
    `;
  }).join('');
  
  // 사용자 항목 클릭 이벤트
  userList.querySelectorAll('.user-item').forEach(item => {
    item.addEventListener('click', (e) => {
      if (e.target.classList.contains('btn-delete') || e.target.closest('.btn-delete')) {
        e.stopPropagation();
        const submissionId = item.dataset.id;
        deleteSubmission(submissionId);
        return;
      }
      
      const submissionId = item.dataset.id;
      const submission = filteredSubmissions.find(sub => sub.id === submissionId);
      if (submission) {
        selectSubmission(submission);
      }
    });
  });
}

// 제출 데이터 선택
async function selectSubmission(submission) {
  selectedSubmission = submission;
  
  // 선택된 항목 하이라이트
  document.querySelectorAll('.user-item').forEach(item => {
    item.classList.toggle('selected', item.dataset.id === submission.id);
  });
  
  // 대화 내용 표시
  displayConversation(submission);
  
  // 그림 표시
  await displayDrawing(submission);
}

// 대화 내용 표시
function displayConversation(submission) {
  const conversationContent = document.getElementById('conversation-content');
  
  if (!submission.conversation || submission.conversation.length === 0) {
    conversationContent.innerHTML = '<p class="empty-text">대화 내역이 없습니다.</p>';
    return;
  }
  
  conversationContent.innerHTML = `
    <div class="conversation-header">
      <h3>💬 대화 내역</h3>
      <div class="conversation-meta">
        <span>대화 시간: ${submission.chatDuration}초</span>
        <span>그림 시간: ${submission.drawingDuration}초</span>
      </div>
    </div>
    <div class="conversation-messages">
      ${submission.conversation.map(msg => {
        const role = msg.role === 'user' ? '사용자' : '챗봇';
        const roleClass = msg.role === 'user' ? 'user-msg' : 'bot-msg';
        return `
          <div class="conversation-message ${roleClass}">
            <div class="message-role">${role}</div>
            <div class="message-text">${escapeHtml(msg.content)}</div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

// 그림 표시
async function displayDrawing(submission) {
  const drawingContent = document.getElementById('drawing-content');
  
  if (!submission.imagePath) {
    drawingContent.innerHTML = '<p class="empty-text">그림이 없습니다.</p>';
    return;
  }
  
  try {
    // Storage에서 이미지 URL 가져오기
    const imageRef = ref(storage, submission.imagePath);
    const imageUrl = await getDownloadURL(imageRef);
    
    drawingContent.innerHTML = `
      <div class="drawing-header">
        <h3>🎨 그림</h3>
      </div>
      <div class="drawing-image-container">
        <img src="${imageUrl}" alt="학생 그림" class="drawing-image" onerror="this.parentElement.innerHTML='<p class=\\'error-text\\'>이미지를 불러올 수 없습니다.</p>'">
      </div>
    `;
  } catch (error) {
    console.error('이미지 로드 오류:', error);
    drawingContent.innerHTML = '<p class="error-text">이미지를 불러오는 중 오류가 발생했습니다.</p>';
  }
}

// 제출 데이터 삭제
async function deleteSubmission(submissionId) {
  if (!confirm('정말 이 데이터를 삭제하시겠습니까?')) {
    return;
  }
  
  try {
    const submissionRef = doc(db, 'submissions', submissionId);
    await deleteDoc(submissionRef);
    
    // 목록에서 제거
    allSubmissions = allSubmissions.filter(sub => sub.id !== submissionId);
    
    // 선택된 항목이 삭제된 경우 초기화
    if (selectedSubmission?.id === submissionId) {
      selectedSubmission = null;
      document.getElementById('conversation-content').innerHTML = 
        '<p class="empty-text">사용자를 선택해주세요</p>';
      document.getElementById('drawing-content').innerHTML = 
        '<p class="empty-text">사용자를 선택해주세요</p>';
    }
    
    // UI 업데이트
    displayDateFilters();
    displayUserList();
    
    alert('데이터가 삭제되었습니다.');
  } catch (error) {
    console.error('삭제 오류:', error);
    alert('데이터 삭제 중 오류가 발생했습니다.');
  }
}

// HTML 이스케이프 함수
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
