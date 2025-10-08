import { useState, useEffect, useRef } from 'react';
import './LiveInterpretationPage.css';

function LiveInterpretationPage() {
    const [socket, setSocket] = useState(null);
    const [isConnected, setIsConnected] = useState(false);
    const [connectionError, setConnectionError] = useState('');
    
    const [cameraStream, setCameraStream] = useState(null);
    const [cameraError, setCameraError] = useState('');
    const [isCameraActive, setIsCameraActive] = useState(false);
    const [cameraRetrying, setCameraRetrying] = useState(false);
    const [videoLoaded, setVideoLoaded] = useState(false);
    const [videoError, setVideoError] = useState('');
    
    const [cleanVideo, setCleanVideo] = useState(null);
    const [allPredictions, setAllPredictions] = useState([]);
    const [completeSentence, setCompleteSentence] = useState('');
    const [wordCount, setWordCount] = useState(0);
    const [modeInfo, setModeInfo] = useState({
        fingerspelling_mode: true,
        number_mode: false,
        draw_landmarks: true
    });
    
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const reconnectTimeoutRef = useRef(null);
    const frameIntervalRef = useRef(null);

    useEffect(() => {
        const connectWebSocket = () => {
            try {
                console.log('🔄 Connecting to ASL Backend...');
                const ws = new WebSocket('ws://localhost:8000/ws/live_session');
                
                ws.onopen = () => {
                    console.log('✅ Connected to ASL Backend');
                    setIsConnected(true);
                    setConnectionError('');
                    setSocket(ws);
                };
                
                ws.onmessage = (event) => {
                    const data = JSON.parse(event.data);
                    
                    if (data.type === 'connected') {
                        console.log('🎯 Backend confirmed connection');
                        setConnectionError('');
                    } else if (data.type === 'frame_processed') {
                        setCleanVideo(data.clean_video);
                        setAllPredictions(data.all_predictions);
                        setCompleteSentence(data.complete_sentence);
                        setWordCount(data.word_count);
                        setModeInfo(data.mode_info);
                    } else if (data.type === 'command_result') {
                        setAllPredictions(data.all_predictions);
                        setCompleteSentence(data.complete_sentence);
                        setWordCount(data.word_count);
                        setModeInfo(data.mode_info);
                    }
                };
                
                ws.onerror = (error) => {
                    console.error('❌ WebSocket error:', error);
                    setConnectionError('Backend connection failed. Make sure web_wrapper.py is running.');
                };
                
                ws.onclose = (event) => {
                    console.log('❌ Disconnected from ASL Backend');
                    setIsConnected(false);
                    setSocket(null);
                    
                    if (!event.wasClean) {
                        setConnectionError('Connection lost. Attempting to reconnect...');
                        reconnectTimeoutRef.current = setTimeout(connectWebSocket, 3000);
                    }
                };
                
            } catch (error) {
                console.error('❌ WebSocket connection error:', error);
                setConnectionError('Failed to connect. Is the backend running?');
                reconnectTimeoutRef.current = setTimeout(connectWebSocket, 5000);
            }
        };
        
        connectWebSocket();
        
        return () => {
            if (reconnectTimeoutRef.current) {
                clearTimeout(reconnectTimeoutRef.current);
            }
        };
    }, []);

    const startCamera = async () => {
        setCameraRetrying(true);
        setCameraError('');
        setVideoError('');
        setVideoLoaded(false);
        
        try {
            console.log('🎥 Requesting camera access...');
            
            const stream = await navigator.mediaDevices.getUserMedia({ 
                video: { 
                    width: 640, 
                    height: 480,
                    facingMode: 'user'
                } 
            });
            
            console.log('✅ Camera access granted!');
            
            if (videoRef.current) {
                // Complete reset of video element
                videoRef.current.srcObject = null;
                videoRef.current.load();
                
                // Wait then set the stream
                setTimeout(async () => {
                    videoRef.current.srcObject = stream;
                    videoRef.current.muted = true;
                    videoRef.current.autoplay = true;
                    videoRef.current.playsInline = true;
                    
                    // Force play and check for content
                    try {
                        await videoRef.current.play();
                        console.log('✅ Video playing');
                        
                        // Check for video content repeatedly
                        const checkVideo = () => {
                            if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
                                console.log('✅ Video content loaded:', videoRef.current.videoWidth, 'x', videoRef.current.videoHeight);
                                setVideoLoaded(true);
                                startFrameCapture();
                            } else {
                                console.log('⚠️ Still waiting for video content...');
                                setTimeout(checkVideo, 500);
                            }
                        };
                        
                        setTimeout(checkVideo, 1000);
                        
                    } catch (playError) {
                        console.error('❌ Video play failed:', playError);
                        setVideoError('Click the video area to start');
                    }
                }, 200);
            }
            
            setCameraStream(stream);
            setIsCameraActive(true);
            setCameraError('');
            setCameraRetrying(false);
            
        } catch (err) {
            console.error('❌ Camera error:', err);
            setCameraRetrying(false);
            
            let errorMessage = '';
            switch (err.name) {
                case 'NotAllowedError':
                    errorMessage = 'Camera permission denied. Please click Allow when prompted and try again.';
                    break;
                case 'NotFoundError':
                    errorMessage = 'No camera found. Please connect a camera and try again.';
                    break;
                case 'NotReadableError':
                    errorMessage = 'Camera is being used by another application. Close other apps and try again.';
                    break;
                case 'OverconstrainedError':
                    errorMessage = 'Camera constraints not supported. Trying with different settings...';
                    setTimeout(() => startCameraSimple(), 1000);
                    return;
                default:
                    errorMessage = `Camera error: ${err.message}`;
            }
            
            setCameraError(errorMessage);
        }
    };

    const startCameraSimple = async () => {
        try {
            console.log('🎥 Trying simplified camera access...');
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.muted = true;
                videoRef.current.autoplay = true;
                
                try {
                    await videoRef.current.play();
                    setVideoLoaded(true);
                    startFrameCapture();
                } catch (playError) {
                    console.warn('⚠️ Simple video autoplay failed:', playError);
                    setVideoError('Click video to start');
                }
            }
            
            setCameraStream(stream);
            setIsCameraActive(true);
            setCameraError('');
            setCameraRetrying(false);
            setVideoError('');
            
        } catch (err) {
            setCameraError(`Simplified camera access failed: ${err.message}`);
            setCameraRetrying(false);
        }
    };

    const forceVideoRefresh = () => {
        if (videoRef.current && cameraStream) {
            console.log('🔄 Forcing video refresh...');
            videoRef.current.srcObject = null;
            setTimeout(async () => {
                videoRef.current.srcObject = cameraStream;
                try {
                    await videoRef.current.play();
                    setVideoLoaded(true);
                    if (!frameIntervalRef.current) {
                        startFrameCapture();
                    }
                } catch (e) {
                    console.log('Play error:', e);
                }
            }, 100);
        }
    };

    const handleVideoClick = async () => {
        if (videoRef.current && !videoLoaded) {
            try {
                await videoRef.current.play();
                setVideoLoaded(true);
                if (!frameIntervalRef.current) {
                    startFrameCapture();
                }
            } catch (error) {
                console.error('Manual play failed:', error);
            }
        }
    };

    const debugCamera = async () => {
        console.log('🔍 Starting camera debug...');
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            
            console.log('✅ Camera access OK');
            console.log('📹 Stream tracks:', stream.getVideoTracks());
            console.log('📹 Video track settings:', stream.getVideoTracks()[0]?.getSettings());
            
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                console.log('✅ Video element assigned stream');
                
                setTimeout(() => {
                    console.log('📺 Video element state:', {
                        videoWidth: videoRef.current.videoWidth,
                        videoHeight: videoRef.current.videoHeight,
                        readyState: videoRef.current.readyState,
                        currentTime: videoRef.current.currentTime
                    });
                }, 2000);
            }
            
            setTimeout(() => {
                stream.getTracks().forEach(track => track.stop());
                console.log('🛑 Debug stream stopped');
            }, 5000);
            
        } catch (error) {
            console.error('❌ Debug failed:', error);
        }
    };

    const testCameraSimple = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            
            const testVideo = document.createElement('video');
            testVideo.srcObject = stream;
            testVideo.autoplay = true;
            testVideo.muted = true;
            testVideo.style.width = '320px';
            testVideo.style.height = '240px';
            testVideo.style.border = '2px solid red';
            testVideo.style.position = 'fixed';
            testVideo.style.top = '10px';
            testVideo.style.right = '10px';
            testVideo.style.zIndex = '9999';
            
            document.body.appendChild(testVideo);
            
            setTimeout(() => {
                stream.getTracks().forEach(track => track.stop());
                document.body.removeChild(testVideo);
            }, 5000);
            
        } catch (error) {
            console.error('Simple test failed:', error);
        }
    };

    const stopCamera = () => {
        if (cameraStream) {
            cameraStream.getTracks().forEach(track => track.stop());
            setCameraStream(null);
        }
        
        if (frameIntervalRef.current) {
            clearInterval(frameIntervalRef.current);
            frameIntervalRef.current = null;
        }
        
        setIsCameraActive(false);
        setCameraError('');
        setVideoError('');
        setVideoLoaded(false);
        setCleanVideo(null);
        
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        
        console.log('🛑 Camera stopped');
    };

    const startFrameCapture = () => {
        if (frameIntervalRef.current) {
            clearInterval(frameIntervalRef.current);
        }
        
        console.log('🎬 Starting frame capture...');
        frameIntervalRef.current = setInterval(() => {
            if (socket && socket.readyState === WebSocket.OPEN && isCameraActive && videoLoaded) {
                captureAndSendFrame();
            }
        }, 100);
    };

    const captureAndSendFrame = () => {
        if (!videoRef.current || !canvasRef.current || !socket) return;
        
        const video = videoRef.current;
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        
        if (video.videoWidth === 0 || video.videoHeight === 0) return;
        
        canvas.width = 640;
        canvas.height = 480;
        ctx.drawImage(video, 0, 0, 640, 480);
        
        const frameData = canvas.toDataURL('image/jpeg', 0.7);
        
        try {
            socket.send(JSON.stringify({
                type: 'video_frame',
                frame_data: frameData
            }));
        } catch (error) {
            console.error('❌ Error sending frame:', error);
        }
    };

    const sendCommand = (command) => {
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: 'command',
                command: command
            }));
        } else {
            setConnectionError('Cannot send command: Not connected to backend');
        }
    };

    useEffect(() => {
        return () => {
            stopCamera();
            if (reconnectTimeoutRef.current) {
                clearTimeout(reconnectTimeoutRef.current);
            }
        };
    }, []);

    const getSentenceText = () => {
        if (completeSentence) return completeSentence;
        if (isCameraActive) return 'Make ASL gestures to build a sentence...';
        return 'Start camera to begin recognition';
    };

    const getProcessingText = () => {
        if (!isConnected) return 'Connect to backend first';
        if (!isCameraActive) return 'Start camera to see ASL processing';
        return 'Waiting for processing...';
    };

    const getPredictionsText = () => {
        if (isCameraActive) return 'Waiting for ASL gestures...';
        return 'Start camera to see predictions';
    };

    return (
        <div className="live-interpretation-page">
            <h1>🤖 Live ASL Recognition</h1>
            
            <div className="status-section">
                <div className={`status-item ${isConnected ? 'connected' : 'disconnected'}`}>
                    Backend: <span>
                        {isConnected ? '🟢 Connected' : '🔴 Disconnected'}
                    </span>
                </div>
                <div className={`status-item ${isCameraActive ? 'connected' : 'disconnected'}`}>
                    Camera: <span>
                        {isCameraActive ? '🟢 Active' : '🔴 Inactive'}
                    </span>
                </div>
                <div className={`status-item ${videoLoaded ? 'connected' : 'disconnected'}`}>
                    Video: <span>
                        {videoLoaded ? '🟢 Loaded' : '🔄 Loading'}
                    </span>
                </div>
                <div className="status-item">
                    Mode: {modeInfo.fingerspelling_mode ? '🔤 Fingerspelling' : '🗣️ Gloss'}
                </div>
                <div className="status-item">
                    Numbers: {modeInfo.number_mode ? '🔢 ON' : '❌ OFF'}
                </div>
                <div className="status-item">
                    Words: <span style={{color: '#4CAF50', fontWeight: 'bold'}}>{wordCount}</span>
                </div>
            </div>
            
            {connectionError && (
                <div className="error-message">
                    ⚠️ {connectionError}
                    <br />
                    <small>Make sure to run: <code>python web_wrapper.py</code> in your backend folder</small>
                </div>
            )}
            
            {cameraError && (
                <div className="error-message">
                    📷 {cameraError}
                </div>
            )}
            
            {videoError && (
                <div className="error-message">
                    📺 {videoError}
                </div>
            )}
            
            <div className="camera-controls">
                {!isCameraActive ? (
                    <button 
                        onClick={startCamera} 
                        disabled={cameraRetrying}
                        className="camera-btn start-camera"
                    >
                        {cameraRetrying ? '🔄 Starting Camera...' : '🎥 Start Camera'}
                    </button>
                ) : (
                    <button 
                        onClick={stopCamera}
                        className="camera-btn stop-camera"
                    >
                        🛑 Stop Camera
                    </button>
                )}
            </div>
            
            <div className="debug-section" style={{textAlign: 'center', marginBottom: '20px'}}>
                <button onClick={debugCamera} className="debug-btn" style={{margin: '0 10px'}}>
                    🔍 Debug Camera
                </button>
                <button onClick={testCameraSimple} className="debug-btn" style={{margin: '0 10px'}}>
                    🎥 Simple Test
                </button>
                <button onClick={forceVideoRefresh} className="debug-btn" style={{margin: '0 10px'}}>
                    🔄 Refresh Video
                </button>
            </div>
            
            {isCameraActive && (
                <div className="controls-section">
                    <button onClick={() => sendCommand('toggle_fingerspelling')}>
                        🔤 Toggle Mode (K)
                    </button>
                    <button onClick={() => sendCommand('toggle_number')}>
                        🔢 Numbers (L)
                    </button>
                    <button onClick={() => sendCommand('clear')}>
                        🗑️ Clear All (V)
                    </button>
                    <button onClick={() => sendCommand('delete_last')}>
                        ⌫ Delete Last
                    </button>
                </div>
            )}
            
            <div className="video-section">
                <div className="camera-container">
                    <h3>📹 Your Camera</h3>
                    {isCameraActive ? (
                        <div className="video-wrapper">
                            <video 
                                ref={videoRef} 
                                autoPlay 
                                muted 
                                playsInline
                                width="640" 
                                height="480"
                                onClick={handleVideoClick}
                                style={{
                                    maxWidth: '100%',
                                    height: 'auto',
                                    backgroundColor: '#000',
                                    border: videoLoaded ? '3px solid #4CAF50' : '3px solid #ff9800',
                                    cursor: videoLoaded ? 'default' : 'pointer'
                                }}
                            />
                            <div className="video-debug">
                                Status: {videoLoaded ? '🟢 Video Loaded' : '🔄 Click video area if stuck loading'}
                                {videoError && <span style={{color: '#f44336'}}> | {videoError}</span>}
                            </div>
                        </div>
                    ) : (
                        <div className="camera-placeholder">
                            <div className="placeholder-content">
                                <h4>Camera Not Active</h4>
                                <p>Click Start Camera to begin ASL recognition</p>
                            </div>
                        </div>
                    )}
                </div>
                
                <div className="processed-container">
                    <h3>🎯 ASL Processing</h3>
                    {cleanVideo && isCameraActive ? (
                        <div className="processed-wrapper">
                            <img 
                                src={cleanVideo} 
                                alt="Processed with landmarks" 
                                width="640" 
                                height="480"
                                style={{
                                    maxWidth: '100%',
                                    height: 'auto',
                                    border: '3px solid #764ba2'
                                }}
                            />
                            <div className="processing-debug">
                                📊 Processing Active - Landmarks & Predictions
                            </div>
                        </div>
                    ) : (
                        <div className="processing-placeholder">
                            <div className="placeholder-content">
                                {isConnected && isCameraActive ? (
                                    <>
                                        <div className="loading-spinner"></div>
                                        <p>Processing video with your cv2main.py models...</p>
                                    </>
                                ) : (
                                    <>
                                        <h4>Ready for Processing</h4>
                                        <p>{getProcessingText()}</p>
                                    </>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
            
            <canvas ref={canvasRef} style={{ display: 'none' }} />
            
            <div className="predictions-section">
                <div className="sentence-display">
                    <h3>📝 Complete Sentence:</h3>
                    <div className="sentence-text">
                        {getSentenceText()}
                    </div>
                </div>
                
                <div className="words-display">
                    <h4>🔤 Individual Words ({wordCount}):</h4>
                    <div className="words-list">
                        {allPredictions.length > 0 ? (
                            allPredictions.map((prediction, index) => (
                                <span key={index} className="word-chip">
                                    {prediction}
                                </span>
                            ))
                        ) : (
                            <div className="no-predictions">
                                {getPredictionsText()}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default LiveInterpretationPage;
