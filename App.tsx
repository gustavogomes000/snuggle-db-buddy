import React, { useState, useEffect, useRef } from 'react';
import { 
  StyleSheet, 
  Text, 
  View, 
  ImageBackground, 
  Image, 
  TouchableOpacity, 
  Linking,
  Dimensions,
  Animated,
  ScrollView,
  StatusBar,
  Modal,
  SafeAreaView
} from 'react-native';
import { Audio } from 'expo-av';
import { BlurView } from 'expo-blur';
import { supabase } from './src/services/supabase';

const { width, height } = Dimensions.get('window');
const AUDIO_STREAM_URL = 'https://server29.srvsh.com.br:7618/stream';

// --- Realtime Hooks ---

function useNews() {
  const [news, setNews] = useState<any[]>([]);

  useEffect(() => {
    fetchNews();
    const subscription = supabase
      .channel('public:news')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'news' }, () => {
        fetchNews();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  async function fetchNews() {
    try {
      const { data, error } = await supabase
        .from('news')
        .select('*')
        .eq('is_published', true)
        .order('created_at', { ascending: false });
      if (!error && data) setNews(data);
    } catch (err) {
      console.warn('News fetch failed:', err);
    }
  }
  return { news };
}

function usePromotions() {
  const [promotions, setPromotions] = useState<any[]>([]);

  useEffect(() => {
    fetchPromotions();
    const subscription = supabase
      .channel('public:promotions')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'promotions' }, () => {
        fetchPromotions();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  async function fetchPromotions() {
    try {
      const { data, error } = await supabase
        .from('promotions')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });
      if (!error && data) setPromotions(data); 
    } catch (err) {
       console.warn('Promos fetch failed:', err);
    }
  }
  return { promotions };
}

function useProgramming() {
  const [programming, setProgramming] = useState<any[]>([]);

  useEffect(() => {
    fetchProgramming();
    const subscription = supabase
      .channel('public:programacao')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'programacao' }, () => {
        fetchProgramming();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(subscription);
    };
  }, []);

  async function fetchProgramming() {
    const { data, error } = await supabase
      .from('programacao')
      .select('*')
      .eq('is_active', true);
    
    // Sort logic could also be done via Postgres query, but we do it manually to ensure robust sorting by day then time
    if (!error && data) {
      const sortedData = [...data].sort((a, b) => {
        const daysMap: Record<string, number> = {
          'Domingo': 0, 'Segunda-feira': 1, 'Terça-feira': 2, 'Quarta-feira': 3, 'Quinta-feira': 4, 'Sexta-feira': 5, 'Sábado': 6
        };
        const dayA = daysMap[a.day_of_week] !== undefined ? daysMap[a.day_of_week] : 7;
        const dayB = daysMap[b.day_of_week] !== undefined ? daysMap[b.day_of_week] : 7;
        if (dayA !== dayB) return dayA - dayB;
        if (a.start_time < b.start_time) return -1;
        if (a.start_time > b.start_time) return 1;
        return 0;
      });
      setProgramming(sortedData);
    }
  }
  return { programming };
}

// --- Components ---

const OnAirBadge = () => {
  const pulseAnim = useRef(new Animated.Value(1)).current;
  useEffect(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.15, duration: 600, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true })
        ])
      ).start();
  }, []);
  return (
     <Animated.View style={[styles.onAirBadge, { transform: [{ scale: pulseAnim }] }]}>
        <View style={styles.recordDot} />
        <Text style={styles.onAirBadgeText}>NO AR</Text>
     </Animated.View>
  );
};

export default function App() {
  const [activeTab, setActiveTab] = useState('Home');
  const [sound, setSound] = useState<Audio.Sound | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [streamStatus, setStreamStatus] = useState('Toque para iniciar');
  const [isLoading, setIsLoading] = useState(false);
  
  const { news } = useNews();
  const { promotions } = usePromotions();
  const { programming } = useProgramming();

  // News Details Modal State
  const [selectedNews, setSelectedNews] = useState<any>(null);

  // Popup Promos State
  const [popupPromo, setPopupPromo] = useState<any>(null);
  const [popupDismissedIds, setPopupDismissedIds] = useState<number[]>([]);

  // Animações
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // --- Promo Popup Logic ---
  useEffect(() => {
    if (promotions.length > 0) {
      const defaultPopup = promotions.find((p: any) => p.show_as_popup === true && !popupDismissedIds.includes(p.id));
      if (defaultPopup && !popupPromo) {
         setPopupPromo(defaultPopup);
         if (defaultPopup.popup_duration_seconds) {
           setTimeout(() => {
             dismissPopup(defaultPopup.id);
           }, defaultPopup.popup_duration_seconds * 1000);
         }
      }
    }
  }, [promotions, popupDismissedIds]);

  const dismissPopup = (id: number) => {
    if (!popupDismissedIds.includes(id)) {
      setPopupDismissedIds(prev => [...prev, id]);
    }
    setPopupPromo(null);
  };

  // --- Audio Logic ---
  useEffect(() => {
    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: true,
      playsInSilentModeIOS: true,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });

    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 1000,
      useNativeDriver: true,
    }).start();

    let animLoop: Animated.CompositeAnimation | null = null;
    if (isPlaying) {
      animLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.05, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true })
        ])
      );
      animLoop.start();
    } else {
      pulseAnim.stopAnimation();
      pulseAnim.setValue(1);
    }

    return () => {
      if (animLoop) animLoop.stop();
      if (sound) sound.unloadAsync();
    };
  }, [sound, isPlaying]);

  const togglePlayStream = async () => {
    if (isLoading) return;
    try {
      if (isPlaying && sound) {
        setStreamStatus('Pausado');
        setIsPlaying(false);
        await sound.pauseAsync();
      } else {
        setIsLoading(true);
        setStreamStatus('Sintonizando...');
        if (!sound) {
          const { sound: newSound } = await Audio.Sound.createAsync(
            { uri: AUDIO_STREAM_URL },
            { shouldPlay: true, isMuted: isMuted }
          );
          setSound(newSound);
          newSound.setOnPlaybackStatusUpdate((status: any) => {
            if (status.isLoaded) {
              if (status.isPlaying) {
                setStreamStatus('No Ar (Ao Vivo)');
                setIsPlaying(true);
              } else if (!status.isPlaying && !status.isBuffering) {
                setStreamStatus('Pausado');
                setIsPlaying(false);
              }
            } else if (status.error) {
              setStreamStatus('Sem Conexão...');
              setIsPlaying(false);
            }
          });
        } else {
          await sound.playAsync();
        }
        setIsLoading(false);
      }
    } catch (error) {
      console.error(error);
      setStreamStatus('Erro de Conexão');
      setIsPlaying(false);
      setIsLoading(false);
    }
  };

  const toggleMute = async () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (sound) await sound.setIsMutedAsync(nextMuted);
  };

  const openLink = async (url: string, fallbackUrl?: string) => {
    if (fallbackUrl) {
      const canOpen = await Linking.canOpenURL(fallbackUrl);
      if (canOpen) {
        await Linking.openURL(fallbackUrl);
        return;
      }
    }
    try {
      await Linking.openURL(url);
    } catch (e) {
      console.error(e);
    }
  };

  const formatDate = (dateString: string) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      const day = String(date.getDate()).padStart(2, '0');
      const monthNames = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
      const month = monthNames[date.getMonth()];
      const year = date.getFullYear();
      if (isNaN(date.getTime())) return dateString;
      return `${day} de ${month}, ${year}`;
    } catch {
      return dateString;
    }
  };

  const isProgramOnAir = (programDay: string, startTime: string, endTime: string) => {
    if (!programDay || !startTime || !endTime) return false;
    const now = new Date();
    const dayNames = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    const currentDayStr = dayNames[now.getDay()].toLowerCase();
    const bdDayStr = programDay.toLowerCase().split('-')[0];
    
    if (!bdDayStr.includes(currentDayStr) && !currentDayStr.includes(bdDayStr)) {
      return false;
    }
    
    let currentMinutes = now.getHours() * 60 + now.getMinutes();
    const [startH, startM] = startTime.split(':').map(Number);
    const [endH, endM] = endTime.split(':').map(Number);
    if (isNaN(startH) || isNaN(endH)) return false;

    const startTotal = startH * 60 + startM;
    let endTotal = endH * 60 + endM;
    
    if (endTotal <= startTotal) {
       endTotal += 24 * 60;
       if (currentMinutes < startTotal) {
          currentMinutes += 24 * 60;
       }
    }
    return currentMinutes >= startTotal && currentMinutes < endTotal;
  };

  return (
    <View style={styles.rootContainer}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      
      {/* BACKGROUND GLOBAL */}
      <ImageBackground source={require('./assets/modern_fluid_bg.png')} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />

      {/* ÁREA DE CONTEÚDO PRINCIPAL (TAB RENDERER) */}
      <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
        
        {/* --- TAB 1: HOME (PLAYER) --- */}
        {activeTab === 'Home' && (
          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            <View style={styles.topSection}>
              <Image source={require('./assets/LogoTOP.png')} style={styles.logoTop} resizeMode="contain" />
              <Text style={styles.sloganText}>O MUNDO É TOP</Text>
            </View>

            <View style={styles.centerSection}>
              <Animated.View style={[ styles.artworkContainer, isPlaying && styles.glowEffect, { transform: [{ scale: pulseAnim }] } ]}>
                <Image source={require('./assets/ModeloTOP.png')} style={styles.modeloImage} resizeMode="cover" />
              </Animated.View>

              <BlurView intensity={70} tint="dark" style={styles.glassCardPlayer}>
                <View style={styles.playerGrid}>
                  <TouchableOpacity onPress={togglePlayStream} style={styles.playButtonContainer}>
                    <Image source={isPlaying ? require('./assets/Pause.png') : require('./assets/Play.png')} style={styles.playIcon} />
                  </TouchableOpacity>

                  <View style={styles.statusCol}>
                    <View style={{flexDirection: 'row', alignItems: 'center'}}>
                      <Image source={require('./assets/aovivo.png')} style={[styles.aoVivoIcon, { opacity: isPlaying ? 1 : 0.4 }]} />
                      <Text style={styles.statusText} numberOfLines={1}>{streamStatus}</Text>
                    </View>
                    <Text style={styles.radiomarkText}>Rádio 100% Digital</Text>
                  </View>

                  <TouchableOpacity onPress={toggleMute} style={styles.volumeButtonContainer}>
                    <Image source={isMuted ? require('./assets/VolumeOff.png') : require('./assets/VolumeHigh.png')} style={styles.volumeIcon} />
                  </TouchableOpacity>
                </View>
              </BlurView>
            </View>

            <View style={{ paddingHorizontal: 20, paddingTop: 40, paddingBottom: 20 }}>
              <Text style={styles.sectionHeader}>Nossas Redes</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.socialHScrollView}>
                <TouchableOpacity onPress={() => openLink('https://aparecidaetop.com.br')} style={styles.socialBtnFlat}>
                  <Image source={require('./assets/website.png')} style={styles.socialIconLarge} resizeMode="contain" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openLink('https://instagram.com/aparecidaetop', 'instagram://user?username=aparecidaetop')} style={styles.socialBtnFlat}>
                  <Image source={require('./assets/instagram.png')} style={styles.socialIconLarge} resizeMode="contain" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openLink('https://youtube.com/@aparecidaetop', 'vnd.youtube://channel/UClJfD-poR7nnataiZpEy8Ow')} style={styles.socialBtnFlat}>
                  <Image source={require('./assets/youtube.png')} style={styles.socialIconLarge} resizeMode="contain" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => openLink('https://api.whatsapp.com/send?phone=5562992843335')} style={styles.socialBtnFlat}>
                  <Image source={require('./assets/Whatsapp.png')} style={styles.socialIconLarge} resizeMode="contain" />
                </TouchableOpacity>
              </ScrollView>
            </View>
          </ScrollView>
        )}

        {/* --- TAB 2: NOTÍCIAS --- */}
        {activeTab === 'News' && (
          <SafeAreaView style={{flex: 1}}>
             <View style={styles.tabHeader}>
               <Text style={styles.tabTitle}>Notícias e Podcasts</Text>
             </View>
             <ScrollView contentContainerStyle={styles.scrollListContent}>
               {news.length === 0 ? (
                 <Text style={styles.emptyText}>Buscando novidades...</Text>
               ) : (
                 news.map((item, index) => (
                   <TouchableOpacity key={item.id || index} onPress={() => setSelectedNews(item)} activeOpacity={0.8}>
                     <BlurView intensity={50} tint="dark" style={styles.newsCard}>
                       {item.image_url && <Image source={{ uri: item.image_url }} style={styles.newsCardImg} />}
                       <View style={styles.newsCardContent}>
                         <Text style={styles.newsDate}>{formatDate(item.created_at)}</Text>
                         <Text style={styles.newsTitle} numberOfLines={2}>{item.title}</Text>
                       </View>
                     </BlurView>
                   </TouchableOpacity>
                 ))
               )}
             </ScrollView>
          </SafeAreaView>
        )}

        {/* --- TAB 3: PROMOÇÕES --- */}
        {activeTab === 'Promos' && (
          <SafeAreaView style={{flex: 1}}>
             <View style={styles.tabHeader}>
               <Text style={styles.tabTitle}>Promoções</Text>
             </View>
             <ScrollView contentContainerStyle={styles.scrollListContent}>
               {promotions.length === 0 ? (
                 <Text style={styles.emptyText}>Nenhuma promoção ativa no momento.</Text>
               ) : (
                 promotions.map((promo, index) => (
                   <BlurView key={promo.id || index} intensity={50} tint="dark" style={styles.promoCard}>
                     {promo.image_url && <Image source={{ uri: promo.image_url }} style={styles.promoCardImg} />}
                     <View style={styles.promoContent}>
                       <Text style={styles.promoTitle}>{promo.title}</Text>
                       {promo.description && <Text style={styles.promoDesc}>{promo.description}</Text>}
                       {promo.link && (
                         <TouchableOpacity style={styles.actionBtn} onPress={() => openLink(promo.link)}>
                           <Text style={styles.actionBtnText}>Participar / Saiba Mais</Text>
                         </TouchableOpacity>
                       )}
                     </View>
                   </BlurView>
                 ))
               )}
             </ScrollView>
          </SafeAreaView>
        )}

        {/* --- TAB 4: GRADE --- */}
        {activeTab === 'Schedule' && (
          <SafeAreaView style={{flex: 1}}>
             <View style={styles.tabHeader}>
               <Text style={styles.tabTitle}>Grade de Programação</Text>
             </View>
             <ScrollView contentContainerStyle={styles.scrollListContent}>
               {programming.length === 0 ? (
                 <Text style={styles.emptyText}>Carregando grade...</Text>
               ) : (
                 programming.map((prog, index) => {
                   const onAir = isProgramOnAir(prog.day_of_week, prog.start_time, prog.end_time);
                   return (
                     <BlurView key={prog.id || index} intensity={50} tint={onAir ? "light" : "dark"} style={[styles.programCard, onAir && styles.programCardOnAir]}>
                       <View style={styles.programLeft}>
                         <Text style={styles.programTime}>{prog.start_time?.substring(0,5)} - {prog.end_time?.substring(0,5)}</Text>
                         <Text style={styles.programDay}>{prog.day_of_week}</Text>
                       </View>
                       <View style={styles.programRight}>
                         <Text style={styles.programTitle} numberOfLines={1}>{prog.program_name}</Text>
                         <Text style={styles.programPresenter}>com {prog.presenter}</Text>
                         {onAir && <OnAirBadge />}
                       </View>
                     </BlurView>
                   );
                 })
               )}
             </ScrollView>
          </SafeAreaView>
        )}
      </Animated.View>

      {/* --- MENU INFERIOR (TABS) --- */}
      <BlurView intensity={90} tint="dark" style={styles.bottomTabBar}>
        <TouchableOpacity style={styles.tabButton} onPress={() => setActiveTab('Home')}>
          <Text style={[styles.tabLabel, activeTab === 'Home' && styles.tabLabelActive]}>Ouvir</Text>
          {activeTab === 'Home' && <View style={styles.tabDot} />}
        </TouchableOpacity>
        
        <TouchableOpacity style={styles.tabButton} onPress={() => setActiveTab('News')}>
          <Text style={[styles.tabLabel, activeTab === 'News' && styles.tabLabelActive]}>Notícias</Text>
          {activeTab === 'News' && <View style={styles.tabDot} />}
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabButton} onPress={() => setActiveTab('Promos')}>
          <Text style={[styles.tabLabel, activeTab === 'Promos' && styles.tabLabelActive]}>Promoções</Text>
          {activeTab === 'Promos' && <View style={styles.tabDot} />}
        </TouchableOpacity>

        <TouchableOpacity style={styles.tabButton} onPress={() => setActiveTab('Schedule')}>
          <Text style={[styles.tabLabel, activeTab === 'Schedule' && styles.tabLabelActive]}>Grade</Text>
          {activeTab === 'Schedule' && <View style={styles.tabDot} />}
        </TouchableOpacity>
      </BlurView>

      {/* --- MODAL DETALHES NOTÍCIA --- */}
      <Modal visible={!!selectedNews} animationType="slide" transparent={true} onRequestClose={() => setSelectedNews(null)}>
        <BlurView intensity={90} tint="dark" style={styles.modalBg}>
          <SafeAreaView style={{flex: 1}}>
            <ScrollView contentContainerStyle={styles.modalScroll}>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedNews(null)}>
                <Text style={styles.closeBtnText}>Fechar [X]</Text>
              </TouchableOpacity>
              
              {selectedNews?.image_url && <Image source={{uri: selectedNews.image_url}} style={styles.modalHeroImg} />}
              <Text style={styles.modalDate}>{formatDate(selectedNews?.created_at)}</Text>
              <Text style={styles.modalTitle}>{selectedNews?.title}</Text>
              <View style={styles.modalDivider} />
              
              <Text style={styles.modalContent}>{selectedNews?.content || selectedNews?.summary}</Text>
              
              {selectedNews?.podcast_link && (
                <TouchableOpacity style={styles.podcastLargeBtn} onPress={() => openLink(selectedNews.podcast_link)}>
                  <Text style={styles.podcastLargeBtnText}>📻 Escutar Podcast</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </SafeAreaView>
        </BlurView>
      </Modal>

      {/* --- EVENTO DO MODAL DE POPUP DE PROMOÇÃO (Show_As_Popup) --- */}
      <Modal visible={!!popupPromo} animationType="fade" transparent={true} onRequestClose={() => popupPromo && dismissPopup(popupPromo.id)}>
        <View style={styles.popupBg}>
          <BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill} />
          <View style={styles.popupContainer}>
            <TouchableOpacity style={styles.popupCloseBtnTop} onPress={() => popupPromo && dismissPopup(popupPromo.id)}>
              <Text style={styles.popupCloseBtnText}>✕</Text>
            </TouchableOpacity>
            {popupPromo?.image_url ? (
              <Image source={{uri: popupPromo.image_url}} style={styles.popupImg} resizeMode="cover" />
            ) : (
              <View style={styles.popupNoImg}><Text style={styles.promoTitle}>{popupPromo?.title}</Text></View>
            )}
            <View style={styles.popupFooter}>
               <Text style={styles.popupTitle}>{popupPromo?.title}</Text>
               {popupPromo?.link ? (
                 <TouchableOpacity style={styles.popupActionBtn} onPress={() => {  if (popupPromo?.link) openLink(popupPromo.link); }}>
                   <Text style={styles.actionBtnText}>Conferir Promoção</Text>
                 </TouchableOpacity>
               ) : (
                 <TouchableOpacity style={styles.popupActionBtn} onPress={() => popupPromo && dismissPopup(popupPromo.id)}>
                   <Text style={styles.actionBtnText}>Fechar</Text>
                 </TouchableOpacity>
               )}
            </View>
          </View>
        </View>
      </Modal>

    </View>
  );
}

const styles = StyleSheet.create({
  rootContainer: { flex: 1, backgroundColor: '#000' },
  scrollContent: { paddingBottom: 130 },
  topSection: { paddingTop: 60, alignItems: 'center' },
  logoTop: { height: 70, width: 200 },
  sloganText: {
    fontSize: 12, fontWeight: '800', color: '#FFC700',
    letterSpacing: 4, marginTop: 5, textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: {width: 0, height: 1}, textShadowRadius: 2,
  },
  centerSection: { alignItems: 'center', marginTop: 20, paddingHorizontal: 20 },
  artworkContainer: {
    width: width * 0.70, height: width * 0.70, borderRadius: (width * 0.70) / 2,
    overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,199,0,0.4)',
    backgroundColor: '#001A38', marginBottom: 30,
  },
  glowEffect: { shadowColor: '#0064BA', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 1, shadowRadius: 40, elevation: 20 },
  modeloImage: { width: '100%', height: '100%' },
  glassCardPlayer: {
    width: '100%', borderRadius: 25, padding: 20, overflow: 'hidden',
    borderColor: 'rgba(255, 255, 255, 0.1)', borderWidth: 1,
  },
  playerGrid: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  playButtonContainer: {
    width: 65, height: 65, borderRadius: 32.5, backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center',
  },
  playIcon: { width: 35, height: 35 },
  statusCol: { flex: 1, marginLeft: 15 },
  aoVivoIcon: { width: 18, height: 18, marginRight: 5 },
  statusText: { fontSize: 18, fontWeight: '800', color: '#FFF' },
  radiomarkText: { fontSize: 12, color: 'rgba(255,255,255,0.6)', fontWeight: '600', marginTop: 2 },
  volumeButtonContainer: { width: 40, alignItems: 'flex-end' },
  volumeIcon: { width: 28, height: 28 },

  sectionHeader: { color: '#FFC700', fontWeight: '900', fontSize: 18, marginBottom: 15 },
  socialHScrollView: { flexDirection: 'row', alignItems: 'center' },
  socialBtnFlat: { backgroundColor: 'rgba(255,255,255,0.05)', padding: 15, borderRadius: 20, marginRight: 15, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  socialIconLarge: { width: 30, height: 30 },

  tabHeader: { paddingTop: 60, paddingHorizontal: 20, paddingBottom: 10 },
  tabTitle: { fontSize: 26, fontWeight: '900', color: '#FFC700' },
  scrollListContent: { paddingHorizontal: 20, paddingBottom: 130 },
  emptyText: { color: '#fff', opacity: 0.6, marginTop: 20 },

  newsCard: {
    borderRadius: 20, marginBottom: 15, overflow: 'hidden', borderColor: 'rgba(255, 255, 255, 0.1)', borderWidth: 1,
  },
  newsCardImg: { width: '100%', height: 140, backgroundColor: 'rgba(0,0,0,0.3)' },
  newsCardContent: { padding: 15 },
  newsDate: { color: '#FFC700', fontSize: 11, fontWeight: '700', marginBottom: 5 },
  newsTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  promoCard: { borderRadius: 20, marginBottom: 20, overflow: 'hidden', borderColor: 'rgba(255, 255, 255, 0.2)', borderWidth: 1 },
  promoCardImg: { width: '100%', height: 180, backgroundColor: '#111' },
  promoContent: { padding: 15 },
  promoTitle: { color: '#fff', fontSize: 18, fontWeight: '900', marginBottom: 5 },
  promoDesc: { color: 'rgba(255,255,255,0.8)', fontSize: 14, marginBottom: 15 },
  actionBtn: { backgroundColor: '#0064BA', paddingVertical: 12, borderRadius: 30, alignItems: 'center' },
  actionBtnText: { color: '#FFF', fontWeight: '800', fontSize: 14 },

  programCard: { flexDirection: 'row', borderRadius: 20, marginBottom: 10, padding: 15, borderColor: 'rgba(255,255,255,0.05)', borderWidth: 1, alignItems: 'center' },
  programCardOnAir: { borderColor: '#FF004D', backgroundColor: 'rgba(255,0,77,0.15)' },
  programLeft: { width: 75, borderRightWidth: 1, borderRightColor: 'rgba(255,255,255,0.1)', paddingRight: 10, marginRight: 15 },
  programTime: { color: '#FFC700', fontSize: 13, fontWeight: '800', textAlign: 'center' },
  programDay: { color: '#ccc', fontSize: 10, textAlign: 'center', marginTop: 4 },
  programRight: { flex: 1 },
  programTitle: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  programPresenter: { color: '#aaa', fontSize: 13, marginTop: 2 },
  onAirBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FF004D', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, alignSelf: 'flex-start', marginTop: 8 },
  recordDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#FFF', marginRight: 5 },
  onAirBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '900' },

  bottomTabBar: { position: 'absolute', bottom: 20, left: 20, right: 20, height: 75, borderRadius: 35, overflow: 'hidden', borderColor: 'rgba(255, 255, 255, 0.1)', borderWidth: 1, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingHorizontal: 10 },
  tabButton: { alignItems: 'center', justifyContent: 'center', flex: 1, height: '100%' },
  tabLabel: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.5)', marginTop: 4 },
  tabLabelActive: { color: '#FFC700', fontWeight: '900' },
  tabDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#FFC700', marginTop: 4 },

  modalBg: { flex: 1 },
  modalScroll: { padding: 20, paddingBottom: 60 },
  closeBtn: { alignSelf: 'flex-end', marginBottom: 15, marginTop: 20, padding: 10, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 20 },
  closeBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  modalHeroImg: { width: '100%', height: 220, borderRadius: 20, marginBottom: 20 },
  modalDate: { color: '#FFC700', fontSize: 12, fontWeight: '700', marginBottom: 5 },
  modalTitle: { color: '#fff', fontSize: 24, fontWeight: '900' },
  modalDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginVertical: 20 },
  modalContent: { color: '#ddd', fontSize: 16, lineHeight: 24 },
  podcastLargeBtn: { backgroundColor: '#0064BA', paddingVertical: 15, borderRadius: 30, alignItems: 'center', marginTop: 30 },
  podcastLargeBtnText: { color: '#FFF', fontWeight: '800', fontSize: 16 },

  popupBg: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  popupContainer: { width: width * 0.85, backgroundColor: '#1A1A1A', borderRadius: 25, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 20 }, shadowOpacity: 0.8, shadowRadius: 30, elevation: 15, borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1 },
  popupCloseBtnTop: { position: 'absolute', top: 10, right: 10, zIndex: 10, width: 35, height: 35, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  popupCloseBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  popupImg: { width: '100%', height: 260 },
  popupNoImg: { width: '100%', height: 160, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center', padding: 20 },
  popupFooter: { padding: 20 },
  popupTitle: { color: '#fff', fontSize: 20, fontWeight: '900', marginBottom: 15, textAlign: 'center' },
  popupActionBtn: { backgroundColor: '#FFC700', paddingVertical: 14, borderRadius: 30, alignItems: 'center' },
});
