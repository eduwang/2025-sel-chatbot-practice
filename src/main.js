import './style.css';
import { auth, db, storage } from './firebaseConfig.js';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, addDoc } from 'firebase/firestore';
import { ref, uploadString } from 'firebase/storage';

// ChatGPT API 설정
const CHATGPT_API_URL = 'https://api.openai.com/v1/chat/completions';
const CHATGPT_API_KEY = import.meta.env.VITE_CHATGPT_API_KEY;

// 대화 상태 관리
let conversationHistory = [];
let turnCount = 0;
const MIN_TURNS = 3;
const MAX_TURNS = 7;
let isDrawingMode = false;

// 시간 측정 변수
let chatStartTime = null;
let chatEndTime = null;
let drawingStartTime = null;
let currentUser = null;

// 초기화
document.addEventListener('DOMContentLoaded', () => {
  // 인증 상태 확인
  onAuthStateChanged(auth, (user) => {
    if (user) {
      currentUser = user;
      initChatbot(user);
    } else {
      // 로그인되지 않은 경우 메인 페이지로 리다이렉트
      window.location.href = 'index.html';
    }
  });
});

function initChatbot(user) {
  const app = document.querySelector('#app');
  
  app.innerHTML = `
    <div class="student-container">
      <div class="user-info-student">
        <div class="user-profile-student">
          <img src="${user.photoURL || ''}" alt="프로필" class="user-avatar-student" onerror="this.style.display='none'">
          <div class="user-details-student">
            <p class="user-name-student">${user.displayName || '사용자'}</p>
            <p class="user-email-student">${user.email || ''}</p>
          </div>
        </div>
      </div>
      <div class="header">
        <h1>🌟 오늘 하루는 어땠나요?</h1>
        <p class="subtitle">챗봇과 대화하며 하루를 돌아보세요</p>
      </div>
      
      <div id="chat-container" class="chat-container">
        <div class="chat-messages" id="chat-messages">
          <div class="message bot-message">
            <div class="message-content">
              안녕하세요! 오늘 하루 학교 공부는 어땠나요? 자유롭게 이야기해주세요. 😊
            </div>
          </div>
        </div>
        
        <div class="chat-input-container" id="chat-input-container">
          <input 
            type="text" 
            id="user-input" 
            class="chat-input" 
            placeholder="메시지를 입력하세요..."
            autocomplete="off"
          />
          <button id="send-btn" class="send-btn">전송</button>
        </div>
        
        <div class="chat-controls" id="chat-controls" style="display: none;">
          <button id="end-chat-btn" class="btn btn-end-chat">
            💬 Chatbot과의 대화 끝내기
          </button>
        </div>
      </div>
      
      <div id="drawing-container" class="drawing-container" style="display: none;">
        <h2>🎨 오늘 하루를 그림으로 표현해보세요</h2>
        <div class="canvas-wrapper">
          <canvas id="drawing-canvas" width="800" height="600"></canvas>
        </div>
        <div class="drawing-controls">
          <button id="clear-btn" class="btn btn-clear">지우기</button>
          <button id="submit-btn" class="btn btn-submit">제출하기</button>
        </div>
      </div>
    </div>
  `;

  setupChatbot();
}

function setupChatbot() {
  const userInput = document.getElementById('user-input');
  const sendBtn = document.getElementById('send-btn');
  const endChatBtn = document.getElementById('end-chat-btn');
  
  // Enter 키로 전송
  userInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });
  
  // 전송 버튼 클릭
  sendBtn.addEventListener('click', sendMessage);
  
  // 대화 끝내기 버튼
  endChatBtn.addEventListener('click', endConversation);
  
  // 초기 시스템 메시지
  conversationHistory.push({
    role: 'system',
    content: '당신은 중고등학생들의 사회정서학습을 돕는 따뜻하고 친근한 상담 챗봇입니다. 학생들의 하루 학교 생활에 대해 공감하고 격려하며 대화를 이어가세요. 대화는 자연스럽고 따뜻한 톤으로 진행하세요.'
  });
}

async function sendMessage() {
  const userInput = document.getElementById('user-input');
  const message = userInput.value.trim();
  
  if (!message) return;
  
  // 첫 메시지인 경우 대화 시작 시간 기록
  if (chatStartTime === null) {
    chatStartTime = new Date();
  }
  
  // 사용자 메시지 표시
  addMessageToChat('user', message);
  userInput.value = '';
  
  // 대화 히스토리에 추가
  conversationHistory.push({
    role: 'user',
    content: message
  });
  
  turnCount++;
  
  // 로딩 표시
  const loadingId = addMessageToChat('bot', '생각 중...', true);
  
  try {
    // ChatGPT API 호출
    const response = await fetch(CHATGPT_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${CHATGPT_API_KEY}`
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: conversationHistory,
        temperature: 0.7,
        max_tokens: 500
      })
    });
    
    if (!response.ok) {
      throw new Error(`API Error: ${response.status}`);
    }
    
    const data = await response.json();
    const botMessage = data.choices[0].message.content;
    
    // 로딩 메시지 제거하고 실제 응답 표시
    removeLoadingMessage(loadingId);
    addMessageToChat('bot', botMessage);
    
    // 대화 히스토리에 추가
    conversationHistory.push({
      role: 'assistant',
      content: botMessage
    });
    
    // 대화 턴 수에 따라 '대화 끝내기' 버튼 표시
    if (turnCount >= MIN_TURNS) {
      document.getElementById('chat-controls').style.display = 'block';
    }
    
    // 최대 턴 수 도달 시 자동으로 대화 종료
    if (turnCount >= MAX_TURNS) {
      setTimeout(() => {
        endConversation();
      }, 1000);
    }
    
  } catch (error) {
    console.error('ChatGPT API Error:', error);
    removeLoadingMessage(loadingId);
    addMessageToChat('bot', '죄송합니다. 오류가 발생했습니다. 다시 시도해주세요.');
  }
}

function addMessageToChat(role, message, isLoading = false) {
  const chatMessages = document.getElementById('chat-messages');
  const messageDiv = document.createElement('div');
  const messageId = `msg-${Date.now()}-${Math.random()}`;
  messageDiv.id = messageId;
  messageDiv.className = `message ${role}-message`;
  
  messageDiv.innerHTML = `
    <div class="message-content ${isLoading ? 'loading' : ''}">
      ${message}
    </div>
  `;
  
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  
  return messageId;
}

function removeLoadingMessage(messageId) {
  const message = document.getElementById(messageId);
  if (message) {
    message.remove();
  }
}

function endConversation() {
  if (turnCount < MIN_TURNS) {
    alert(`최소 ${MIN_TURNS}번 이상 대화를 나눈 후에 그림 그리기를 시작할 수 있습니다.`);
    return;
  }
  
  // 대화 종료 시간 기록
  chatEndTime = new Date();
  
  // 그림 그리기 시작 시간 기록
  drawingStartTime = new Date();
  
  // 채팅 영역 숨기기
  document.getElementById('chat-container').style.display = 'none';
  
  // 그림 그리기 영역 표시
  isDrawingMode = true;
  document.getElementById('drawing-container').style.display = 'block';
  
  // 그림 그리기 초기화
  initDrawingCanvas();
}

function initDrawingCanvas() {
  const canvas = document.getElementById('drawing-canvas');
  const ctx = canvas.getContext('2d');
  
  // 캔버스 초기화 - 하얀 배경
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  
  // 검정색 펜 설정
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  
  let isDrawing = false;
  let lastX = 0;
  let lastY = 0;
  
  // 마우스 이벤트
  function startDrawing(e) {
    isDrawing = true;
    const rect = canvas.getBoundingClientRect();
    lastX = e.clientX - rect.left;
    lastY = e.clientY - rect.top;
  }
  
  function draw(e) {
    if (!isDrawing) return;
    
    const rect = canvas.getBoundingClientRect();
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;
    
    ctx.beginPath();
    ctx.moveTo(lastX, lastY);
    ctx.lineTo(currentX, currentY);
    ctx.stroke();
    
    lastX = currentX;
    lastY = currentY;
  }
  
  function stopDrawing() {
    isDrawing = false;
  }
  
  // 터치 이벤트 (모바일 지원)
  function startDrawingTouch(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousedown', {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    canvas.dispatchEvent(mouseEvent);
  }
  
  function drawTouch(e) {
    e.preventDefault();
    const touch = e.touches[0];
    const mouseEvent = new MouseEvent('mousemove', {
      clientX: touch.clientX,
      clientY: touch.clientY
    });
    canvas.dispatchEvent(mouseEvent);
  }
  
  function stopDrawingTouch(e) {
    e.preventDefault();
    const mouseEvent = new MouseEvent('mouseup', {});
    canvas.dispatchEvent(mouseEvent);
  }
  
  // 이벤트 리스너 등록
  canvas.addEventListener('mousedown', startDrawing);
  canvas.addEventListener('mousemove', draw);
  canvas.addEventListener('mouseup', stopDrawing);
  canvas.addEventListener('mouseout', stopDrawing);
  
  // 터치 이벤트
  canvas.addEventListener('touchstart', startDrawingTouch);
  canvas.addEventListener('touchmove', drawTouch);
  canvas.addEventListener('touchend', stopDrawingTouch);
  canvas.addEventListener('touchcancel', stopDrawingTouch);
  
  // 지우기 버튼
  document.getElementById('clear-btn').addEventListener('click', () => {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  });
  
  // 제출하기 버튼
  document.getElementById('submit-btn').addEventListener('click', async () => {
    await submitDrawing(canvas);
  });
}

// 그림 제출 함수
async function submitDrawing(canvas) {
  const submitBtn = document.getElementById('submit-btn');
  const originalText = submitBtn.innerHTML;
  
  try {
    // 버튼 비활성화 및 로딩 표시
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>제출 중...</span>';
    
    // 제출 시간 기록
    const submitTime = new Date();
    
    // 시간 계산 (밀리초 단위)
    const chatDuration = chatEndTime && chatStartTime 
      ? Math.floor((chatEndTime - chatStartTime) / 1000) // 초 단위
      : 0;
    
    const drawingDuration = drawingStartTime 
      ? Math.floor((submitTime - drawingStartTime) / 1000) // 초 단위
      : 0;
    
    // 날짜와 시간 정보 추출
    const year = submitTime.getFullYear();
    const month = String(submitTime.getMonth() + 1).padStart(2, '0');
    const day = String(submitTime.getDate()).padStart(2, '0');
    const date = `${year}-${month}-${day}`;
    const hour = submitTime.getHours();
    const minute = submitTime.getMinutes();
    
    // 대화 내역 추출 (system 메시지 제외)
    const conversationMessages = conversationHistory.filter(msg => msg.role !== 'system');
    
    // Canvas를 JPG 형식으로 변환
    const imageData = canvas.toDataURL('image/jpeg', 0.9);
    
    // Storage에 이미지 업로드
    const imageRef = ref(storage, `drawings/${currentUser.uid}/${Date.now()}.jpg`);
    await uploadString(imageRef, imageData, 'data_url');
    
    // 이미지 URL 가져오기 (Storage 경로)
    const imagePath = imageRef.fullPath;
    
    // Firestore에 데이터 저장
    const submissionData = {
      userName: currentUser.displayName || '사용자',
      userEmail: currentUser.email || '',
      chatDuration: chatDuration, // 초 단위
      drawingDuration: drawingDuration, // 초 단위
      imagePath: imagePath,
      submittedAt: submitTime.toISOString(),
      userId: currentUser.uid,
      // 날짜와 시간 정보
      date: date, // YYYY-MM-DD 형식
      hour: hour, // 0-23
      minute: minute, // 0-59
      // 대화 내역
      conversation: conversationMessages // 사용자와 챗봇의 대화 내역 전체
    };
    
    await addDoc(collection(db, 'submissions'), submissionData);
    
    // 성공 메시지
    alert('제출이 완료되었습니다! 감사합니다. 😊');
    
    // 메인 페이지로 리다이렉트
    window.location.href = 'index.html';
    
  } catch (error) {
    console.error('제출 오류:', error);
    alert('제출 중 오류가 발생했습니다. 다시 시도해주세요.');
    
    // 버튼 복원
    submitBtn.disabled = false;
    submitBtn.innerHTML = originalText;
  }
}
