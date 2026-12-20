import React, { useEffect, useState } from "react";
import axios from "axios";
import "./Tickets.css";

const Tickets = ({ env }) => {
  const [tasks, setTasks] = useState([]);
  const [error, setError] = useState("");
  // Nginx in the frontend container forwards /api/dev -> backend-dev:3001 and /api/prod -> backend-prod:3002
  const devApi = process.env.REACT_APP_DEV_API_URL || "/api/dev";
  const prodApi = process.env.REACT_APP_PROD_API_URL || "/api/prod";
  const apiUrl = `${env === "dev" ? devApi : prodApi}/api/tickets`;
  useEffect(() => {
    setError("");
    axios
      .get(apiUrl)
      .then((response) => setTasks(response.data.tasks))
      .catch((error) => {
        console.error("Error fetching data:", error);
        setError(`Could not load ${env} tickets. Is the ${env} backend running?`);
      });
  }, [apiUrl, env]);

  return (
    <div className="tickets-container">
      <h1>{env.toUpperCase()} Tickets</h1>
      {error && <p className="error-message" style={{ color: "red" }}>{error}</p>}
      <div className="task-container">
        <div className="column completed">
          <h2>Completed Tickets</h2>
          <ul>
            {tasks.filter(task => task.completed).map((task, index) => (
              <li key={index} className="task-item">
                {task.title} ({task.description})
                <br />
                <span className="created-at">Created At: {task.created_at}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="column pending">
          <h2>Pending Tickets</h2>
          <ul>
            {tasks.filter(task => !task.completed).map((task, index) => (
              <li key={index} className="task-item">
                {task.title} ({task.description})
                <br />
                <span className="created-at">Created At: {task.created_at}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default Tickets;
