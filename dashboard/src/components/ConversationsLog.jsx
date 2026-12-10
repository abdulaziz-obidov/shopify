import React from 'react';

export default function ConversationsLog({ messages, loading }) {
  return (
    <div className="card section-card">
      <div className="section-header">
        <div>
          <h2 className="section-title">Recent Customer Conversations</h2>
          <p className="section-sub">
            Latest storefront & simulator messages stored in PostgreSQL.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="empty-state">Loading conversations...</div>
      ) : messages.length === 0 ? (
        <div className="empty-state">
          No messages yet. Try asking a question in the Live Widget Simulator on the right.
        </div>
      ) : (
        <div className="log-list">
          {messages.map((msg) => {
            const recCount = Array.isArray(msg.recommended_product_ids)
              ? msg.recommended_product_ids.length
              : 0;
            const isUser = msg.role === 'user';

            return (
              <div key={msg.id} className="log-item">
                <div className="log-meta">
                  <div className="log-meta-left">
                    <span className={`pill ${isUser ? 'user' : 'assistant'}`}>
                      {isUser ? 'Customer' : 'Aura AI'}
                    </span>
                    <span className="mono">
                      session: {String(msg.session_id || '').slice(0, 10)}
                    </span>
                    {!isUser && recCount > 0 && (
                      <span className="pill in">
                        {recCount} product{recCount > 1 ? 's' : ''} recommended
                      </span>
                    )}
                  </div>
                  <span className="product-handle">
                    {msg.created_at
                      ? new Date(msg.created_at).toLocaleString()
                      : ''}
                  </span>
                </div>
                <p className="log-content">{msg.content}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
