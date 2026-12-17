import type { MessageCatalog } from '../translator'

export const portfolioMessages = {
  chooseWallet: ['Choose wallet', '지갑 선택', '選擇錢包'],
  chooseAccount: [
    'Choose account, current: {name}',
    '계정 선택, 현재 계정: {name}',
    '選擇帳戶，目前為 {name}'
  ],
  switchAccount: ['Switch to {name}', '{name} 계정으로 전환', '切換至 {name}'],
  closeAccountDrawer: ['Close account drawer', '계정 메뉴 닫기', '關閉帳戶選單'],
  accountDetails: ['Account details', '계정 세부 정보', '帳戶詳情'],
  openZcashSettings: ['Open Zcash settings', 'Zcash 설정 열기', '開啟 Zcash 設定'],
  zcashSettings: ['Zcash settings', 'Zcash 설정', 'Zcash 設定'],
  evmAddressMode: ['EVM address mode', 'EVM 주소 모드', 'EVM 位址模式'],
  loadingIncognitoSetup: [
    'Loading Incognito setup',
    'Incognito 설정 불러오는 중',
    '正在載入 Incognito 設定'
  ],
  copyNetworkAddress: ['Copy {network} address', '{network} 주소 복사', '複製 {network} 位址'],
  addressesUnavailable: ['Addresses unavailable', '주소를 불러올 수 없습니다', '無法載入位址'],
  noAddresses: ['No addresses available', '사용 가능한 주소 없음', '沒有可用的位址'],
  viewAll: ['View all', '전체 보기', '查看全部'],
  addressPreview: ['{name} address preview', '{name} 주소 미리보기', '預覽 {name} 的位址'],
  namedAddresses: ['{name} addresses', '{name} 주소', '{name} 的位址'],
  total: ['Total', '총액', '總計'],
  public: ['Public', '공개', '公開'],
  receive: ['Receive', '받기', '接收'],
  tryAgain: ['Try again', '다시 시도', '再試一次'],
  openMenu: ['Open menu', '메뉴 열기', '開啟選單'],
  menu: ['Menu', '메뉴', '選單'],
  accounts: ['Accounts', '계정', '帳戶'],
  dappConnections: ['DApp connections', '디앱 연결', 'DApp 連線'],
  settings: ['Settings', '설정', '設定'],
  tokens: ['Tokens', '토큰', '代幣'],
  providers: ['Providers', '프라이버시 서비스', '隱私服務'],
  activity: ['Activity', '활동', '交易紀錄'],
  deposit: ['Deposit', '입금', '存入'],
  withdraw: ['Withdraw', '출금', '提領'],
  swap: ['Swap', '스왑', '兌換'],
  loadAddressesFailed: [
    'Unable to load account addresses',
    '계정 주소를 불러올 수 없습니다',
    '無法載入帳戶位址'
  ],
  receiveLoadAddressesFailed: [
    'Unable to load account addresses.',
    '계정 주소를 불러올 수 없습니다.',
    '無法載入帳戶位址。'
  ],
  addNetworks: ['Add more networks', '네트워크 추가', '新增網路'],
  addNow: ['Add now', '지금 추가', '立即新增'],
  moreNetworks: [
    'Ethereum, BNB Chain, Base, and more…',
    'Ethereum, BNB Chain, Base 등…',
    'Ethereum、BNB Chain、Base 等…'
  ],
  balanceHidden: ['Balance hidden', '잔액이 숨겨져 있습니다', '餘額已隱藏'],
  walletBalances: ['Wallet balances', '지갑 잔액', '錢包餘額'],
  partialBalance: ['Partial balance', '일부 잔액만 표시됨', '僅顯示部分餘額'],
  shieldBalanceInfo: [
    'Your combined balance across privacy providers. Shielding keeps this balance hidden from public view onchain.',
    '각 프라이버시 서비스의 잔액 합계입니다. Shield 잔액은 블록체인에 공개되지 않습니다.',
    '各隱私服務的餘額總和。Shield 餘額不會在鏈上公開。'
  ],
  exploreProviders: ['Explore privacy providers', '프라이버시 서비스 보기', '查看隱私服務'],
  providersTotal: [
    'Total across privacy providers',
    '프라이버시 서비스 잔액 합계',
    '各隱私服務的餘額總和'
  ],
  unshieldedAmount: [
    '{amount} remains unshielded.',
    '아직 Shield로 옮기지 않은 금액: {amount}',
    '尚未轉入 Shield：{amount}'
  ],
  showBalances: ['Show balances', '잔액 표시', '顯示餘額'],
  hideBalances: ['Hide balances', '잔액 숨기기', '隱藏餘額'],
  walletBalanceMode: ['Wallet balance mode', '지갑 잔액 모드', '錢包餘額模式'],
  namedBalance: ['{name} balance', '{name} 잔액', '{name}餘額'],
  balanceUnavailable: ['Balance unavailable', '잔액을 확인할 수 없습니다', '無法取得餘額'],
  namedBalanceUnavailable: [
    '{name} balance unavailable',
    '{name} 잔액을 확인할 수 없습니다',
    '無法取得 {name} 餘額'
  ],
  unavailable: ['Unavailable', '확인할 수 없음', '無法取得'],
  retryNamedBalance: ['Retry {name} balance', '{name} 잔액 다시 확인', '重新載入 {name} 餘額'],
  portfolio: ['Portfolio', '자산 현황', '資產總覽'],
  loadingPortfolio: ['Loading portfolio', '자산 현황 불러오는 중', '正在載入資產總覽'],
  loadPortfolioFailed: [
    'Unable to load portfolio',
    '자산 현황을 불러올 수 없습니다',
    '無法載入資產總覽'
  ],
  filterNetworks: ['Filter portfolio by network', '네트워크로 자산 필터링', '依網路篩選資產'],
  portfolioDataSyncing: [
    'Portfolio data is syncing',
    '자산 데이터를 동기화하는 중',
    '正在同步資產資料'
  ],
  portfolioSyncing: ['Syncing portfolio', '자산 현황 동기화 중', '正在同步資產總覽'],
  syncing: ['Syncing', '동기화 중', '同步中'],
  portfolioView: ['Portfolio view', '자산 보기 방식', '資產檢視方式'],
  viewByToken: ['View by token', '토큰별로 보기', '依代幣檢視'],
  showTokenView: ['Show token view', '토큰별로 보기', '依代幣檢視'],
  viewByNetwork: ['View by network', '네트워크별로 보기', '依網路檢視'],
  showChainView: ['Show network view', '네트워크별로 보기', '依網路檢視'],
  portfolioOptions: ['Portfolio options', '자산 현황 옵션', '資產總覽選項'],
  manageTokens: ['Manage tokens', '토큰 관리', '管理代幣'],
  refreshList: ['Refresh list', '목록 새로 고침', '重新整理清單'],
  noNetworks: ['No networks available', '사용 가능한 네트워크 없음', '沒有可用的網路'],
  noNetworkSelected: ['No network selected', '선택한 네트워크 없음', '尚未選擇網路'],
  noAssets: ['No assets found', '자산 없음', '找不到資產'],
  noNetworkAssets: ['No assets on this network', '이 네트워크에 자산이 없습니다', '此網路沒有資產'],
  viewDetailsOnNetwork: [
    'View {symbol} details on {network}',
    '{network}의 {symbol} 상세 보기',
    '查看 {network} 上的 {symbol} 詳細資料'
  ],
  viewFundingDetailsOnNetwork: [
    'View {source} {symbol} details on {network}',
    '{network}의 {source} {symbol} 상세 보기',
    '查看 {network} 上的 {source} {symbol} 詳細資料'
  ],
  collapseLowValue: ['Collapse low value assets', '소액 자산 접기', '收合低價值資產'],
  expandLowValue: ['Expand low value assets', '소액 자산 펼치기', '展開低價值資產'],
  lowValue: ['Low value', '소액 자산', '低價值資產'],
  assetCountOne: ['{count} asset', '자산 {count}개', '{count} 項資產'],
  assetCount: ['{count} assets', '자산 {count}개', '{count} 項資產'],
  namedPortfolio: ['{name} portfolio', '{name} 자산 현황', '{name} 資產總覽'],
  collapseNetworkTokens: ['Collapse {name} tokens', '{name} 토큰 접기', '收合 {name} 代幣'],
  expandNetworkTokens: ['Expand {name} tokens', '{name} 토큰 펼치기', '展開 {name} 代幣'],
  networkTokenBalances: ['{name} token balances', '{name} 토큰 잔액', '{name} 代幣餘額'],
  collapse: ['Collapse', '접기', '收合'],
  viewMore: ['View more', '더 보기', '查看更多'],
  collapseTokenNetworks: ['Collapse {name} networks', '{name} 네트워크 접기', '收合 {name} 網路'],
  expandTokenNetworks: ['Expand {name} networks', '{name} 네트워크 펼치기', '展開 {name} 網路'],
  tokenNetworkBalances: ['{name} network balances', '{name} 네트워크별 잔액', '{name} 各網路餘額'],
  assetDetails: ['Asset details', '자산 상세 정보', '資產詳情'],
  loadingAsset: ['Loading asset', '자산 불러오는 중', '正在載入資產'],
  assetUnavailable: ['Asset unavailable', '자산을 확인할 수 없음', '無法取得資產'],
  refreshAssetFailed: [
    'This asset could not be refreshed. Check your connection.',
    '이 자산을 새로 고칠 수 없습니다. 연결 상태를 확인하세요.',
    '無法重新整理此資產。請檢查網路連線。'
  ],
  assetNotInAccount: [
    'This asset is not available in the selected account.',
    '선택한 계정에는 이 자산이 없습니다.',
    '所選帳戶沒有這項資產。'
  ],
  addressCopied: ['Address copied', '주소를 복사했습니다', '已複製位址'],
  tokenDetails: ['Token details', '토큰 상세 정보', '代幣詳情'],
  network: ['Network', '네트워크', '網路'],
  contractAddress: ['Contract address', '컨트랙트 주소', '合約位址'],
  copyContractAddress: ['Copy contract address', '컨트랙트 주소 복사', '複製合約位址'],
  balanceView: ['Balance view', '잔액 보기 방식', '餘額檢視方式'],
  accountBalances: ['Account balances', '계정 잔액', '帳戶餘額'],
  transparent: ['Transparent', '투명', '透明'],
  balanceBreakdown: ['Balance breakdown', '잔액 내역', '餘額明細'],
  balance: ['Balance', '잔액', '餘額'],
  pending: ['Pending', '대기 중', '待確認'],
  pendingAssetAmount: ['{amount} pending', '확인 대기 중: {amount}', '待確認：{amount}'],
  address: ['Address', '주소', '位址'],
  loadingAddresses: ['Loading addresses', '주소 불러오는 중', '正在載入位址'],
  noAccount: ['No account available', '사용 가능한 계정 없음', '沒有可用的帳戶'],
  account: ['Account', '계정', '帳戶'],
  searchNetwork: ['Search networks', '네트워크 검색', '搜尋網路'],
  noMatchingNetworks: ['No matching networks', '일치하는 네트워크 없음', '找不到符合的網路'],
  accountNetworkAddresses: [
    'Account network addresses',
    '계정의 네트워크별 주소',
    '帳戶的各網路位址'
  ],
  noEnabledNetworkAddresses: [
    'No enabled network addresses are available for this account.',
    '이 계정에 활성화된 네트워크 주소가 없습니다.',
    '此帳戶沒有已啟用的網路位址。'
  ],
  loadAccountAddressesFailed: [
    'Unable to load addresses for this account.',
    '이 계정의 주소를 불러올 수 없습니다.',
    '無法載入此帳戶的位址。'
  ],
  otherChains: ['Other networks', '기타 네트워크', '其他網路'],
  otherChainsAddressMode: [
    'Address mode for other networks',
    '기타 네트워크 주소 모드',
    '其他網路的位址模式'
  ],
  addNetwork: ['Add {network}', '{network} 추가', '新增 {network}'],
  addNamedNetwork: ['Add {network} network', '{network} 네트워크 추가', '新增 {network} 網路'],
  copied: ['Copied', '복사 완료', '已複製'],
  copyAddress: ['Copy address', '주소 복사', '複製位址'],
  showQr: ['Show QR code', 'QR 코드 표시', '顯示 QR Code'],
  copyTypedAddress: [
    'Copy {network} {type} address',
    '{network} {type} 주소 복사',
    '複製 {network} 的 {type}位址'
  ],
  showTypedAddressQr: [
    'Show {network} {type} address QR code',
    '{network} {type} 주소 QR 코드 표시',
    '顯示 {network} 的 {type}位址 QR Code'
  ],
  typedAddress: ['{network} {type} address', '{network} {type} 주소', '{network} 的 {type}位址'],
  namedAddressQr: ['{name} address QR code', '{name} 주소 QR 코드', '{name} 位址的 QR Code'],
  receivingAddress: ['Receiving address', '받는 주소', '收款位址'],
  incognitoAddress: ['Incognito Address', 'Incognito 주소', 'Incognito 位址'],
  incognitoAddressRisk: [
    'Incognito address privacy risk',
    'Incognito 주소 사용 시 개인정보 보호 위험',
    'Incognito 位址的隱私風險'
  ],
  incognitoAddressWarning: [
    'Use Deposit to fund this Incognito address. A direct transfer can expose the link to the sender.',
    '이 Incognito 주소에 자금을 넣으려면 ‘입금’을 사용하세요. 직접 전송하면 이 주소와 보내는 주소의 연관성이 드러날 수 있습니다.',
    '請使用「存入」將資產轉入此 Incognito 位址。直接轉帳可能會暴露此位址與發送人之間的關聯。'
  ],
  showIncognitoAddress: [
    'Show Incognito address?',
    'Incognito 주소를 표시할까요?',
    '要顯示 Incognito 位址嗎？'
  ],
  copyIncognitoAddress: [
    'Copy Incognito address?',
    'Incognito 주소를 복사할까요?',
    '要複製 Incognito 位址嗎？'
  ],
  copyAnyway: ['Copy anyway', '그래도 복사', '仍要複製'],
  selectedReceivingAddressUnavailable: [
    'The selected receiving address is unavailable.',
    '선택한 받는 주소를 사용할 수 없습니다.',
    '所選收款位址無法使用。'
  ],
  closeReceivingAddress: ['Close receiving address', '받는 주소 닫기', '關閉收款位址'],
  publicAddressWarning: [
    'This address and its activity are publicly visible on-chain.',
    '이 주소와 활동은 온체인에 공개됩니다.',
    '此位址及其交易紀錄可在鏈上公開查看。'
  ],
  scanToReceive: [
    'Scan this QR code to get the receiving address.',
    '이 QR 코드를 스캔하면 받는 주소를 확인할 수 있습니다.',
    '掃描此 QR Code 可取得收款位址。'
  ],
  quantumSafeAddressDescription: [
    'Spending from this address uses post-quantum signatures. The address and its activity are public on-chain.',
    '이 주소에서 자산을 보내면 양자내성 서명을 사용합니다. 이 주소와 거래 내역은 온체인에 공개됩니다.',
    '從此位址支出會使用後量子簽章。此位址及其交易紀錄在鏈上公開。'
  ],
  defaultQuantumSafeAddressDescription: [
    'This is your default receiving address. Spending from it uses post-quantum signatures. The address and its activity are public on-chain.',
    '기본 수신 주소입니다. 이 주소에서 자산을 보내면 양자내성 서명을 사용합니다. 이 주소와 거래 내역은 온체인에 공개됩니다.',
    '這是您的預設收款位址。從此位址支出會使用後量子簽章。此位址及其交易紀錄在鏈上公開。'
  ],
  quantumSafeReceiveWarning: [
    'Even if the sender uses a {source} address, funds arrive at this Quantum-Safe address. The sender’s address type does not change.',
    '보내는 사람이 {source} 주소를 사용해도 자산은 이 Quantum-Safe 주소로 들어옵니다. 보내는 주소의 유형은 바뀌지 않습니다.',
    '即使對方使用 {source} 位址，資產也會匯入此 Quantum-Safe 位址。對方的位址類型不會改變。'
  ],
  addressModePublic: ['public', '공개', '公開'],
  loadingPortfolioBalances: [
    'Loading balances from enabled networks.',
    '활성 네트워크의 잔액을 불러오는 중입니다.',
    '正在載入已啟用網路的餘額。'
  ],
  loadingActivity: ['Loading activity', '활동 불러오는 중', '正在載入交易紀錄'],
  recentActivity: ['Recent activity', '최근 활동', '近期交易紀錄'],
  more: ['More', '더 보기', '更多'],
  moreActivityOnExplorer: [
    'More activity on the block explorer',
    '블록 탐색기에서 활동 더 보기',
    '在區塊鏈瀏覽器查看更多交易紀錄'
  ],
  moreFundingActivity: [
    'More {source} activity',
    '{source} 활동 더 보기',
    '查看更多 {source} 交易紀錄'
  ],
  moreFundingActivityOnExplorer: [
    'More {source} activity on the block explorer',
    '블록 탐색기에서 {source} 활동 더 보기',
    '在區塊鏈瀏覽器查看更多 {source} 交易紀錄'
  ],
  sendFromFunding: ['Send from {source}', '{source}에서 전송', '從 {source} 發送'],
  receiveAtFunding: ['Receive at {source}', '{source} 주소로 받기', '以 {source} 位址接收'],
  swapFromFunding: ['Swap from {source}', '{source}에서 스왑', '從 {source} 兌換'],
  shieldFromFunding: ['Shield from {source}', '{source}에서 Shield', '從 {source} 執行 Shield'],
  moveToQuantumSafe: ['Move to Quantum-Safe', 'Quantum-Safe로 이동', '轉移至 Quantum-Safe'],
  copyFundingAddress: ['Copy {source} address', '{source} 주소 복사', '複製 {source} 位址'],
  zcashBalanceBreakdown: ['Zcash balance breakdown', 'Zcash 잔액 내역', 'Zcash 餘額明細']
} as const satisfies MessageCatalog
