// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @notice Cotas fictícias para testnet. Nunca representa investimento ou dinheiro real.
contract DamluShares {
    address public immutable owner;
    mapping(address => bool) public issuers;
    mapping(address => bool) public approved;
    mapping(address => uint256) public balanceOf;
    mapping(bytes32 => bool) public mintedOperation;
    uint256 public totalSupply;
    mapping(address => address) public redemptionOperator;
    mapping(bytes32 => bool) public redeemedOperation;

    event WalletApproval(address indexed wallet, bool approved);
    event IssuerApproval(address indexed issuer, bool approved);
    event SharesIssued(bytes32 indexed operationId, address indexed to, uint256 amount);
    event SharesTransferred(address indexed from, address indexed to, uint256 amount);
    event SharesRedeemed(address indexed from, uint256 amount);

    event RedemptionOperatorChanged(address indexed wallet, address indexed operator);
    event RedemptionProcessed(bytes32 indexed operationId, address indexed wallet, uint256 amount);

    error Unauthorized();
    error InvalidInput();
    error WalletNotApproved();
    error AlreadyIssued();
    error InsufficientBalance();

    constructor() {
        owner = msg.sender;
        issuers[msg.sender] = true;
        approved[msg.sender] = true;
    }

    modifier onlyOwner() { if (msg.sender != owner) revert Unauthorized(); _; }
    modifier onlyIssuer() { if (!issuers[msg.sender]) revert Unauthorized(); _; }

    function setIssuer(address issuer, bool enabled) external onlyOwner {
        if (issuer == address(0)) revert InvalidInput();
        issuers[issuer] = enabled;
        emit IssuerApproval(issuer, enabled);
    }

    function setApproved(address wallet, bool enabled) external onlyOwner {
        if (wallet == address(0)) revert InvalidInput();
        approved[wallet] = enabled;
        emit WalletApproval(wallet, enabled);
    }

    function mintOnce(bytes32 operationId, address to, uint256 amount) external onlyIssuer {
        if (operationId == bytes32(0) || to == address(0) || amount == 0) revert InvalidInput();
        if (!approved[to]) revert WalletNotApproved();
        if (mintedOperation[operationId]) revert AlreadyIssued();
        mintedOperation[operationId] = true;
        balanceOf[to] += amount;
        totalSupply += amount;
        emit SharesIssued(operationId, to, amount);
    }

    function transfer(address to, uint256 amount) external {
        if (to == address(0) || amount == 0) revert InvalidInput();
        if (!approved[msg.sender] || !approved[to]) revert WalletNotApproved();
        if (balanceOf[msg.sender] < amount) revert InsufficientBalance();
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        emit SharesTransferred(msg.sender, to, amount);
    }

    function setRedemptionOperator(address wallet, address operator) external onlyOwner {
        if (wallet == address(0)) revert InvalidInput();
        redemptionOperator[wallet] = operator;
        emit RedemptionOperatorChanged(wallet, operator);
    }

    function redeemOnce(bytes32 operationId, address wallet, uint256 amount) external onlyIssuer {
        if (redemptionOperator[wallet] != msg.sender) revert Unauthorized();
        if (operationId == bytes32(0)) revert InvalidInput();
        if (redeemedOperation[operationId]) revert AlreadyIssued();
        redeemedOperation[operationId] = true;
        _redeem(wallet, amount);
        emit RedemptionProcessed(operationId, wallet, amount);
    }

    function redeem(uint256 amount) external {
        _redeem(msg.sender, amount);
    }

    function _redeem(address wallet, uint256 amount) internal {
        if (amount == 0) revert InvalidInput();
        if (!approved[wallet]) revert WalletNotApproved();
        if (balanceOf[wallet] < amount) revert InsufficientBalance();
        balanceOf[wallet] -= amount;
        totalSupply -= amount;
        emit SharesRedeemed(wallet, amount);
    }
}
