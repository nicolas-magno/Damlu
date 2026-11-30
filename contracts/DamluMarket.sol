// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Mercado fechado de unidades monetárias inteiras e créditos BRL fictícios.
/// @dev Cenário de testnet; não representa moeda, custódia ou cadastro reais.
contract DamluMarket {
    bytes32 public constant DAMLU_MARKET_ID = keccak256("DAMLU_MARKET_V1");
    uint8 public constant BRL = 0;
    uint8 public constant EUR = 1;
    uint8 public constant GBP = 2;
    uint8 public constant USD = 3;
    uint8 public constant ASSET_COUNT = 4;

    address public immutable owner;
    address public manager;
    address public attestor;
    uint16 public spreadBps = 100;
    uint16 public earlyExitBps = 200;
    uint64 public feeVersion = 1;
    uint256 public nextOfferId = 1;
    uint256 public nextBidId = 1;

    struct WalletRule {
        bool approved;
        uint16 jurisdiction;
        uint64 unlockAt;
        uint64 penaltyUntil;
        uint256 maxBalance;
    }
    struct Offer {
        address seller;
        uint8 asset;
        uint256 amount;
        uint256 askCents;
        uint64 expiresAt;
        bool closed;
    }
    struct Bid {
        uint256 offerId;
        address buyer;
        uint256 priceCents;
        uint64 feeVersion;
        uint64 sellerPenaltyUntil;
        bool withdrawn;
    }

    mapping(address => WalletRule) public walletRules;
    mapping(uint16 => bool) public jurisdictionAllowed;
    mapping(uint8 => mapping(address => uint256)) public balanceOf;
    mapping(uint8 => mapping(address => uint256)) public reserved;
    mapping(uint8 => uint256) public totalSupply;
    mapping(uint8 => uint256) public custodyUnits;
    mapping(uint8 => uint64) public attestationUntil;
    mapping(uint8 => bytes32) public attestationSource;
    mapping(uint8 => bool) public mintPaused;
    mapping(uint8 => mapping(address => mapping(address => uint256))) public allowance;
    mapping(uint256 => Offer) public offers;
    mapping(uint256 => Bid) public bids;

    event WalletRuleChanged(address indexed wallet, bool approved, uint16 jurisdiction, uint64 unlockAt, uint64 penaltyUntil, uint256 maxBalance);
    event JurisdictionChanged(uint16 indexed jurisdiction, bool allowed);
    event ReserveAttested(uint8 indexed asset, uint256 custodyUnits, uint64 validUntil, bytes32 sourceHash, bool mintPaused);
    event MintPauseChanged(uint8 indexed asset, bool paused);
    event Issued(uint8 indexed asset, address indexed to, uint256 amount);
    event Transferred(uint8 indexed asset, address indexed from, address indexed to, uint256 amount);
    event OfferOpened(uint256 indexed offerId, address indexed seller, uint8 asset, uint256 amount, uint256 askCents, uint64 expiresAt);
    event OfferClosed(uint256 indexed offerId);
    event BidPlaced(uint256 indexed bidId, uint256 indexed offerId, address indexed buyer, uint256 priceCents);
    event BidWithdrawn(uint256 indexed bidId);
    event TradeSettled(uint256 indexed offerId, uint256 indexed bidId, address indexed seller, address buyer, uint8 asset, uint256 amount, uint256 grossCents, uint256 sellerCents, uint256 feeCents);

    error Unauthorized();
    error InvalidInput();
    error NotApproved(address wallet);
    error JurisdictionBlocked(address wallet);
    error LockupActive(address wallet, uint64 until);
    error ConcentrationExceeded(address wallet, uint256 limit);
    error InsufficientBalance(address wallet, uint8 asset);
    error InsufficientAllowance();
    error ReserveUnavailable(uint8 asset);
    error OfferUnavailable();
    error BidUnavailable();
    error FeeScheduleChanged();

    constructor() {
        owner = msg.sender;
        manager = msg.sender;
        attestor = msg.sender;
        jurisdictionAllowed[1] = true;
        walletRules[msg.sender] = WalletRule(true, 1, 0, 0, type(uint256).max);
    }
    modifier onlyOwner() { if (msg.sender != owner) revert Unauthorized(); _; }
    modifier onlyManager() { if (msg.sender != manager) revert Unauthorized(); _; }
    modifier onlyAttestor() { if (msg.sender != attestor) revert Unauthorized(); _; }

    function setManager(address next) external onlyOwner { if (next == address(0)) revert InvalidInput(); manager = next; }
    function setAttestor(address next) external onlyOwner { if (next == address(0)) revert InvalidInput(); attestor = next; }
    function setFees(uint16 spread, uint16 earlyExit) external onlyManager {
        if (spread > 1000 || earlyExit > 2000) revert InvalidInput();
        spreadBps = spread;
        earlyExitBps = earlyExit;
        feeVersion++;
    }
    function setJurisdiction(uint16 code, bool allowed) external onlyManager {
        if (code == 0) revert InvalidInput();
        jurisdictionAllowed[code] = allowed;
        emit JurisdictionChanged(code, allowed);
    }
    function setWallet(address wallet, bool approved, uint16 jurisdiction, uint64 unlockAt, uint64 penaltyUntil, uint256 maxBalance) external onlyManager {
        if (wallet == address(0) || jurisdiction == 0 || maxBalance == 0) revert InvalidInput();
        walletRules[wallet] = WalletRule(approved, jurisdiction, unlockAt, penaltyUntil, maxBalance);
        emit WalletRuleChanged(wallet, approved, jurisdiction, unlockAt, penaltyUntil, maxBalance);
    }
    function attest(uint8 asset, uint256 custody, uint64 validUntil, bytes32 sourceHash) external onlyAttestor {
        _asset(asset);
        if (validUntil <= block.timestamp || sourceHash == bytes32(0)) revert InvalidInput();
        custodyUnits[asset] = custody;
        attestationUntil[asset] = validUntil;
        attestationSource[asset] = sourceHash;
        mintPaused[asset] = custody < totalSupply[asset];
        emit ReserveAttested(asset, custody, validUntil, sourceHash, mintPaused[asset]);
    }
    function setMintPaused(uint8 asset, bool paused) external onlyOwner {
        _asset(asset);
        bool effectivePause = paused || custodyUnits[asset] < totalSupply[asset];
        mintPaused[asset] = effectivePause;
        emit MintPauseChanged(asset, effectivePause);
    }
    function mint(uint8 asset, address to, uint256 amount) external onlyOwner {
        _asset(asset);
        if (to == address(0) || amount == 0) revert InvalidInput();
        if (mintPaused[asset] || attestationUntil[asset] <= block.timestamp || custodyUnits[asset] < totalSupply[asset] + amount) revert ReserveUnavailable(asset);
        _recipient(to, asset, amount);
        totalSupply[asset] += amount;
        balanceOf[asset][to] += amount;
        emit Issued(asset, to, amount);
    }
    function approve(uint8 asset, address spender, uint256 amount) external {
        _asset(asset);
        if (spender == address(0)) revert InvalidInput();
        allowance[asset][msg.sender][spender] = amount;
    }
    function transfer(uint8 asset, address to, uint256 amount) external {
        _move(asset, msg.sender, to, amount);
    }
    function transferFrom(uint8 asset, address from, address to, uint256 amount) external {
        uint256 permitted = allowance[asset][from][msg.sender];
        if (permitted < amount) revert InsufficientAllowance();
        _move(asset, from, to, amount);
        allowance[asset][from][msg.sender] = permitted - amount;
    }
    function openOffer(uint8 asset, uint256 amount, uint256 askCents, uint64 expiresAt) external returns (uint256 id) {
        if (asset == BRL || asset >= ASSET_COUNT || amount == 0 || askCents == 0 || expiresAt <= block.timestamp) revert InvalidInput();
        _sender(msg.sender);
        if (balanceOf[asset][msg.sender] - reserved[asset][msg.sender] < amount) revert InsufficientBalance(msg.sender, asset);
        reserved[asset][msg.sender] += amount;
        id = nextOfferId++;
        offers[id] = Offer(msg.sender, asset, amount, askCents, expiresAt, false);
        emit OfferOpened(id, msg.sender, asset, amount, askCents, expiresAt);
    }
    function cancelOffer(uint256 id) external {
        Offer storage offer = offers[id];
        if (offer.seller != msg.sender || offer.closed) revert OfferUnavailable();
        offer.closed = true;
        reserved[offer.asset][offer.seller] -= offer.amount;
        emit OfferClosed(id);
    }
    function placeBid(uint256 offerId, uint256 priceCents) external returns (uint256 id) {
        Offer storage offer = offers[offerId];
        if (offer.seller == address(0) || offer.closed || offer.expiresAt <= block.timestamp || priceCents == 0 || priceCents > offer.askCents || msg.sender == offer.seller) revert OfferUnavailable();
        _sender(msg.sender);
        _recipient(msg.sender, offer.asset, offer.amount);
        if (balanceOf[BRL][msg.sender] - reserved[BRL][msg.sender] < offer.amount * priceCents) revert InsufficientBalance(msg.sender, BRL);
        id = nextBidId++;
        bids[id] = Bid(offerId, msg.sender, priceCents, feeVersion, walletRules[offer.seller].penaltyUntil, false);
        emit BidPlaced(id, offerId, msg.sender, priceCents);
    }
    function withdrawBid(uint256 id) external {
        Bid storage bid = bids[id];
        if (bid.buyer != msg.sender || bid.withdrawn) revert BidUnavailable();
        bid.withdrawn = true;
        emit BidWithdrawn(id);
    }
    function acceptBid(uint256 bidId) external {
        Bid storage bid = bids[bidId];
        Offer storage offer = offers[bid.offerId];
        if (bid.buyer == address(0) || bid.withdrawn || offer.closed || offer.seller != msg.sender || offer.expiresAt <= block.timestamp) revert BidUnavailable();
        if (bid.feeVersion != feeVersion || bid.sellerPenaltyUntil != walletRules[offer.seller].penaltyUntil) revert FeeScheduleChanged();
        _sender(offer.seller);
        _recipient(bid.buyer, offer.asset, offer.amount);
        _sender(bid.buyer);
        _recipient(offer.seller, BRL, 0);
        uint256 gross = offer.amount * bid.priceCents;
        uint256 fee = (gross * spreadBps / 10000) + (block.timestamp < walletRules[offer.seller].penaltyUntil ? gross * earlyExitBps / 10000 : 0);
        uint256 net = gross - fee;
        _recipient(offer.seller, BRL, net);
        _recipient(owner, BRL, fee);
        if (balanceOf[BRL][bid.buyer] - reserved[BRL][bid.buyer] < gross) revert InsufficientBalance(bid.buyer, BRL);
        offer.closed = true;
        reserved[offer.asset][offer.seller] -= offer.amount;
        balanceOf[offer.asset][offer.seller] -= offer.amount;
        balanceOf[offer.asset][bid.buyer] += offer.amount;
        balanceOf[BRL][bid.buyer] -= gross;
        balanceOf[BRL][offer.seller] += net;
        balanceOf[BRL][owner] += fee;
        emit Transferred(offer.asset, offer.seller, bid.buyer, offer.amount);
        emit TradeSettled(bid.offerId, bidId, offer.seller, bid.buyer, offer.asset, offer.amount, gross, net, fee);
    }
    function _move(uint8 asset, address from, address to, uint256 amount) internal {
        _asset(asset);
        if (to == address(0) || amount == 0) revert InvalidInput();
        _sender(from);
        _recipient(to, asset, amount);
        if (balanceOf[asset][from] - reserved[asset][from] < amount) revert InsufficientBalance(from, asset);
        balanceOf[asset][from] -= amount;
        balanceOf[asset][to] += amount;
        emit Transferred(asset, from, to, amount);
    }
    function _sender(address wallet) internal view {
        WalletRule memory rule = walletRules[wallet];
        if (!rule.approved) revert NotApproved(wallet);
        if (!jurisdictionAllowed[rule.jurisdiction]) revert JurisdictionBlocked(wallet);
        if (block.timestamp < rule.unlockAt) revert LockupActive(wallet, rule.unlockAt);
    }
    function _recipient(address wallet, uint8 asset, uint256 amount) internal view {
        WalletRule memory rule = walletRules[wallet];
        if (!rule.approved) revert NotApproved(wallet);
        if (!jurisdictionAllowed[rule.jurisdiction]) revert JurisdictionBlocked(wallet);
        if (balanceOf[asset][wallet] + amount > rule.maxBalance) revert ConcentrationExceeded(wallet, rule.maxBalance);
    }
    function _asset(uint8 asset) internal pure {
        if (asset >= ASSET_COUNT) revert InvalidInput();
    }
}
