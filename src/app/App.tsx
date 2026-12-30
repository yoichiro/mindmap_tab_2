import React, { useState, useEffect } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  Box,
  Button,
  Card,
  CardContent,
  TextField,
  Alert,
  CircularProgress,
  Select,
  MenuItem,
} from '@mui/material';
import { Login, Logout, Add } from '@mui/icons-material';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { signInWithEmail, logout } from '../firebase/auth';
import { getPrivateMindmaps, Mindmap } from '../firebase/database';
import MindmapCanvas from '../mindmap/MindmapCanvas';

const MainContent: React.FC = () => {
  const { currentUser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mindmaps, setMindmaps] = useState<Mindmap[] | null>(null);
  const [mindmapsLoading, setMindmapsLoading] = useState(false);
  const [mindmapsError, setMindmapsError] = useState('');
  const [selectedMindmapId, setSelectedMindmapId] = useState<string>('');
  const [editingContent, setEditingContent] = useState<string>('');


  // Get mindmap name from content (first line)
  const getMindmapName = (content: string): string => {
    const firstLine = content.split('\n')[0].trim();
    return firstLine || 'Untitled';
  };

  // Handle mindmap selection
  const handleMindmapSelection = (id: string) => {
    setSelectedMindmapId(id);
  };

  // Auto-select first mindmap when mindmaps are loaded
  useEffect(() => {
    if (mindmaps && mindmaps.length > 0 && !selectedMindmapId) {
      setSelectedMindmapId(mindmaps[0].id);
    }
  }, [mindmaps, selectedMindmapId]);

  // Update editing content when selected mindmap changes
  useEffect(() => {
    if (selectedMindmapId && mindmaps) {
      const selectedMap = mindmaps.find(m => m.id === selectedMindmapId);
      if (selectedMap) {
        setEditingContent(selectedMap.content);
      }
    }
  }, [selectedMindmapId, mindmaps]);

  // Load private mindmaps when user is authenticated
  useEffect(() => {
    const loadMindmaps = async () => {
      if (currentUser) {
        setMindmapsLoading(true);
        setMindmapsError('');

        try {
          const data = await getPrivateMindmaps(currentUser.uid);
          setMindmaps(data);
        } catch (error: any) {
          console.error('Error loading mindmaps:', error);
          setMindmapsError(error.message || 'マインドマップの読み込みに失敗しました');
        } finally {
          setMindmapsLoading(false);
        }
      } else {
        setMindmaps(null);
        setMindmapsError('');
      }
    };

    loadMindmaps();
  }, [currentUser]);

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('メールアドレスとパスワードを入力してください');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await signInWithEmail(email, password);
    } catch (error: any) {
      console.error('Email sign in error:', error);
      setError(error.message || 'ログインに失敗しました');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Sign out error:', error);
    }
  };


  return (
    <Box sx={{ flexGrow: 1 }}>
      <AppBar position="static">
        <Toolbar>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            Mindmap Tab
          </Typography>
          {currentUser && mindmaps && mindmaps.length > 0 && (
            <Select
              value={selectedMindmapId}
              onChange={e => handleMindmapSelection(e.target.value)}
              variant="standard"
              sx={{
                minWidth: 200,
                mr: 2,
                color: 'inherit',
                '.MuiSelect-icon': { color: 'inherit' },
                '&:before': { borderBottomColor: 'rgba(255, 255, 255, 0.42)' },
                '&:after': { borderBottomColor: 'inherit' },
                '&:hover:not(.Mui-disabled):before': {
                  borderBottomColor: 'rgba(255, 255, 255, 0.87)',
                },
              }}
            >
              {mindmaps.map((mindmap) => (
                  <MenuItem key={mindmap.id} value={mindmap.id}>
                    {getMindmapName(mindmap.content)}
                  </MenuItem>
                ))}
            </Select>
          )}
          {currentUser && (
            <Button color="inherit" onClick={handleSignOut} startIcon={<Logout />}>
              ログアウト
            </Button>
          )}
        </Toolbar>
      </AppBar>

      <Box sx={{ width: '100%', height: 'calc(100vh - 64px)', overflow: 'hidden' }}>
        {currentUser ? (
          <>
            {mindmapsLoading ? (
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  height: '100%',
                }}
              >
                <CircularProgress size={40} />
                <Typography variant="body1" sx={{ ml: 2 }}>
                  データを読み込んでいます...
                </Typography>
              </Box>
            ) : mindmapsError ? (
              <Box sx={{ p: 2 }}>
                <Alert severity="error">{mindmapsError}</Alert>
              </Box>
            ) : mindmaps && mindmaps.length > 0 && selectedMindmapId ? (
              <Box sx={{ display: 'flex', width: '100%', height: '100%' }}>
                <Box sx={{ width: '50%', height: '100%' }}>
                  <Card
                    sx={{
                      height: '100%',
                      borderRadius: 0,
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <CardContent
                      sx={{
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        p: '0 !important',
                        overflow: 'hidden',
                      }}
                    >
                      <TextField
                        multiline
                        fullWidth
                        value={editingContent}
                        onChange={e => setEditingContent(e.target.value)}
                        placeholder="マインドマップの内容を編集..."
                        variant="outlined"
                        sx={{
                          flex: 1,
                          '& .MuiOutlinedInput-root': {
                            height: '100%',
                            alignItems: 'flex-start',
                            borderRadius: 0,
                            p: 0,
                          },
                          '& .MuiOutlinedInput-input': {
                            height: '100% !important',
                            overflowY: 'auto !important',
                            fontFamily: 'monospace',
                            p: '8px',
                            resize: 'none',
                          },
                        }}
                      />
                    </CardContent>
                  </Card>
                </Box>
                <Box sx={{ width: '50%', height: '100%', background: '#fafafa' }}>
                  <MindmapCanvas content={editingContent} />
                </Box>
              </Box>
            ) : (
              <Box
                sx={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  height: '100%',
                }}
              >
                <Card sx={{ maxWidth: 400, width: '100%', textAlign: 'center' }}>
                  <CardContent sx={{ py: 4 }}>
                    <Typography variant="h5" component="h2" gutterBottom>
                      最初のマインドマップ
                    </Typography>
                    <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
                      まだマインドマップが作成されていません。
                      最初のマインドマップを作成しましょう。
                    </Typography>
                    <Button
                      variant="contained"
                      size="large"
                      startIcon={<Add />}
                      onClick={() => {
                        console.log('マインドマップ作成');
                      }}
                    >
                      作成する
                    </Button>
                  </CardContent>
                </Card>
              </Box>
            )}
          </>
        ) : (
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              height: '100%',
            }}
          >
            <Card sx={{ maxWidth: 400, width: '100%' }}>
              <CardContent>
                <Typography variant="h5" component="h1" gutterBottom align="center">
                  ログイン
                </Typography>
                <Typography variant="body2" color="text.secondary" align="center" sx={{ mb: 3 }}>
                  Mindmap Tabにアクセスするにはログインが必要です
                </Typography>

                {error && (
                  <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                  </Alert>
                )}

                <Box component="form" onSubmit={handleEmailSignIn} sx={{ mb: 2 }}>
                  <TextField
                    fullWidth
                    label="メールアドレス"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    margin="normal"
                    required
                    disabled={loading}
                  />
                  <TextField
                    fullWidth
                    label="パスワード"
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    margin="normal"
                    required
                    disabled={loading}
                  />
                  <Button
                    type="submit"
                    fullWidth
                    variant="contained"
                    sx={{ mt: 3, mb: 2 }}
                    disabled={loading}
                    startIcon={<Login />}
                  >
                    {loading ? 'ログイン中...' : 'ログイン'}
                  </Button>
                </Box>
              </CardContent>
            </Card>
          </Box>
        )}
      </Box>
    </Box>
  );
};

const App: React.FC = () => {
  return (
    <AuthProvider>
      <MainContent />
    </AuthProvider>
  );
};

export default App;
